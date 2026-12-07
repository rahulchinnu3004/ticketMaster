
import type { PoolClient } from "pg";

export const createIdempotencyKey = async (
    client: PoolClient,
    userId: string,
    idempotencyKey: string,
    requestHash: string
) => {
    const insertResult = await client.query(
        `INSERT INTO idempotency_keys (
            user_id, idempotency_key, request_hash
        )
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, idempotency_key)
        DO NOTHING
        RETURNING id;`,
        [userId, idempotencyKey, requestHash]
    );

    if (insertResult.rows.length > 0) {
        return { claimed: true as const };
    }

    const existingResult = await client.query(
        `SELECT request_hash, reservation_id, response_data
         FROM idempotency_keys
         WHERE user_id = $1 AND idempotency_key = $2`,
        [userId, idempotencyKey]
    );

    const existing = existingResult.rows[0];

    if (!existing) {
        throw new Error("Idempotency record not found");
    }

    if (existing.request_hash !== requestHash) {
        throw new Error("Idempotency key reused with a different request");
    }

    return {
        claimed: false as const,
        existing
    };
};
