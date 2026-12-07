create TABLE idempotency_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL references users(id) ON DELETE CASCADE,
    idempotency_key UUID NOT NULL,
    request_hash TEXT NOT NULL,
    reservation_id UUID references reservations(id) ON DELETE SET NULL,
    response_data JSONB ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_user_idempotency_key
    UNIQUE (user_id, idempotency_key)
)