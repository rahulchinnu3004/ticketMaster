
import { pool } from "../config/db.js";
import { generateRequestHash } from "./requestHash.service.js";
import { createIdempotencyKey } from "./idempotency.service.js";

export const createReservation = async (
  userID: string,
  eventID: string,
  userSeats: string[],
  idempotencyKey: string,
) => {
  
  if (userSeats.length === 0) {
    throw new Error("At least one seat must be selected");
  }

  if (new Set(userSeats).size !== userSeats.length) {
    throw new Error("Duplicate seat IDs are not allowed");
  }

  
  const requestHash = generateRequestHash(eventID, userSeats);

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    
    await client.query("BEGIN");
    transactionStarted = true;


    const idempotencyResult = await createIdempotencyKey(
      client,
      userID,
      idempotencyKey,
      requestHash,
    );

    if (!idempotencyResult.claimed) {
      const responseData = idempotencyResult.existing.response_data;

      if (responseData == null) {
        throw new Error("Idempotency response data is missing");
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return {
        ...responseData,
        replayed: true,
      };
    }

    const checkSeatsQuery = await client.query(
      `SELECT id, venue_seat_id, status
       FROM event_seats
       WHERE event_id = $1
         AND venue_seat_id = ANY($2::UUID[])
       ORDER BY id
       FOR UPDATE;`,
      [eventID, userSeats],
    );

    if (checkSeatsQuery.rows.length !== userSeats.length) {
      throw new Error(
        "One or more seats selected do not exist for this event",
      );
    }

    
    const allAvailable = checkSeatsQuery.rows.every(
      (seat) => seat.status === "available",
    );

    if (!allAvailable) {
      throw new Error("One or more seats are unavailable");
    }

    
    const reservationEntry = await client.query(
      `INSERT INTO reservations (
         user_id,
         event_id,
         status,
         expires_at
       )
       VALUES (
         $1,
         $2,
         'pending',
         NOW() + INTERVAL '10 minutes'
       )
       RETURNING id, expires_at;`,
      [userID, eventID],
    );

    const reservationId = reservationEntry.rows[0].id;
    const expiresAt = reservationEntry.rows[0].expires_at;

    
    const updateSeatsQuery = await client.query(
      `UPDATE event_seats
       SET status = 'reserved',
           reservation_id = $1,
           hold_expires_at = $2
       WHERE event_id = $3
         AND venue_seat_id = ANY($4::UUID[])
       RETURNING id, venue_seat_id;`,
      [reservationId, expiresAt, eventID, userSeats],
    );

    if (updateSeatsQuery.rows.length !== userSeats.length) {
      throw new Error("Not all requested seats were reserved");
    }

    
    const responseData = {
      reservationId,
      expiresAt,
    };

    
    const updateIdempotency = await client.query(
      `UPDATE idempotency_keys
       SET reservation_id = $1,
           response_data = $2
       WHERE user_id = $3
         AND idempotency_key = $4
       RETURNING id;`,
      [
        reservationId,
        JSON.stringify(responseData),
        userID,
        idempotencyKey,
      ],
    );

    if (updateIdempotency.rows.length !== 1) {
      throw new Error("Failed to update idempotency record");
    }

    await client.query("COMMIT");
    transactionStarted = false;

    return {
      ...responseData,
      replayed: false,
    };

  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Error occurred while rolling back transaction:",
          rollbackError,
        );
      }
    }

    throw error;

  } finally {
    client.release();
  }
};
