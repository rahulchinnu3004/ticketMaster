import { pool } from "../config/db.js";
import { PoolClient } from "pg";

export const getReservationById = async (
  reservationId: string,
  userId: string,
) => {
  const result = await pool.query(
    `SELECT
       id,
       user_id,
       event_id,
       status,
       expires_at,
       created_at,
       updated_at
     FROM reservations
     WHERE id = $1
       AND user_id = $2;`,
    [reservationId, userId],
  );

  return result.rows[0] ?? null;
};
export const getUserReservations = async (userId: string) => {
  const result = await pool.query(
    `SELECT
       id,
       user_id,
       event_id,
       status,
       expires_at,
       created_at,
       updated_at
     FROM reservations
     WHERE user_id = $1
     ORDER BY created_at DESC;`,
    [userId],
  );

  return result.rows;
};

export const cancelReservation = async (
  client: PoolClient,
  reservationId: string,
  userId: string,
) => {
  const checkReservationResult = await client.query(
    `SELECT id, status,
       expires_at > clock_timestamp() AS is_active
FROM reservations
WHERE id = $1 AND user_id = $2
FOR UPDATE;`,
    [reservationId, userId],
  );
  if (checkReservationResult.rows.length === 0) {
    throw new Error("Reservation not found or does not belong to the user");
  }

  if (checkReservationResult.rows[0].status !== "pending") {
    throw new Error("Only pending reservations can be canceled");
  }

  if (!checkReservationResult.rows[0].is_active) {
    throw new Error("Reservation has expired.");
  }

  await client.query(
    `UPDATE event_seats
             SET status = 'available',
                 reservation_id = NULL,
                 hold_expires_at = NULL
             WHERE reservation_id = $1 AND status = 'reserved'`,
    [reservationId],
  );

  const resultCancel = await client.query(
    `UPDATE reservations
         SET status = 'cancelled',updated_at = NOW()
         WHERE id = $1 AND user_id = $2 RETURNING id`,
    [reservationId, userId],
  );

  if (resultCancel.rows.length !== 1) {
    throw new Error("Failed to cancel reservation");
  }
  return resultCancel.rows[0].id;
};

export const confirmReservation = async (
  client: PoolClient,
  userId: string,
  reservationId: string,
) => {
  const result = await client.query(
    `SELECT id,status,expires_at > clock_timestamp() AS is_active FROM reservations WHERE id = $1 AND user_id = $2 FOR UPDATE`,
    [reservationId, userId],
  );

  if (result.rows.length === 0) {
    throw new Error("Reservation not found or does not belong to the user");
  }
  if (result.rows[0].status !== "pending") {
    throw new Error("Only pending reservations can be confirmed");
  }
  if (!result.rows[0].is_active) {
    throw new Error("Reservation has expired");
  }
  const requestSeats = await client.query(
    `SELECT COUNT(*) AS expected_seats
FROM event_seats
WHERE reservation_id = $1
  AND status = 'reserved'`,
    [reservationId],
  );
  const seatUpdateResult = await client.query(
    `UPDATE event_seats
   SET status = 'sold',
       hold_expires_at = NULL
   WHERE reservation_id = $1
     AND status = 'reserved'
   RETURNING id`,
    [reservationId],
  );
     const expectedSeatCount = Number(requestSeats.rows[0].expected_seats);

  if (
    expectedSeatCount === 0 ||
    seatUpdateResult.rows.length !== expectedSeatCount
  ) {
    throw new Error("Not all reservation seats could be confirmed");
  }

  const confirmResult = await client.query(
    `UPDATE reservations
   SET status = 'confirmed',
       updated_at = NOW()
   WHERE id = $1
     AND user_id = $2
   RETURNING id`,
    [reservationId, userId],
  );

  if (confirmResult.rows.length !== 1) {
    throw new Error("Failed to confirm reservation");
  }
 
    return confirmResult.rows[0].id;
};
