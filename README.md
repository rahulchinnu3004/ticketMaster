# 🎟️ Ticketmaster MVP

A scalable event ticket booking platform inspired by Ticketmaster, designed to handle concurrent seat reservations, prevent double bookings, and manage reservation lifecycles reliably.

The project focuses on backend engineering concepts such as database transactions, row-level locking, idempotency, asynchronous workers, and distributed system design.

## 🚀 Project Overview

The platform allows users to discover events, select seats, reserve tickets, and complete bookings through a payment workflow.

The primary engineering goal is to ensure that multiple users cannot successfully reserve the same seat, even under high concurrency.

### Key Features

- Event and venue management
- Venue-specific seat inventory
- Transaction-based seat reservations
- PostgreSQL row-level locking
- Reservation expiration mechanism
- Automatic release of expired seats
- Idempotent reservation requests
- Reservation cancellation
- Reservation confirmation
- Background expiration worker
- Graceful worker shutdown

## 🛠️ Tech Stack

| Component | Technology |
|---|---|
| Frontend | React |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| Caching / Queue | Redis |
| Containerization | Docker |
| Reverse Proxy | Nginx |
| Version Control | Git, GitHub |

## 🏗️ Architecture

```text
                 Client
                   |
                   v
              React App
                   |
                   v
                Nginx
                   |
                   v
             Node.js API
                   |
          +--------+--------+
          |                 |
          v                 v
      PostgreSQL          Redis
          |
          v
   Reservation Engine
          |
    +-----+------+
    |            |
    v            v
 Reservation  Expiration
  Service       Worker
```

## 📂 Project Structure

```text
ticketMaster/
│
├── apps/
│   └── api/
│       ├── src/
│       │   ├── config/
│       │   ├── controllers/
│       │   ├── routes/
│       │   ├── services/
│       │   ├── workers/
│       │   └── server.ts
│       ├── package.json
│       └── tsconfig.json
│
├── database/
│   └── migrations/
│
├── infrastructure/
│   └── nginx/
│       └── nginx.conf
│
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## 🗄️ Database Design

The database is designed around event-specific seat inventory.

### Core Tables

| Table | Responsibility |
|---|---|
| users | Stores user information |
| venues | Stores venue information |
| venue_seats | Stores physical venue seat layouts |
| events | Stores event information |
| event_seats | Stores event-specific seat inventory |
| reservations | Stores reservation details |
| reservation_items | Stores seats associated with reservations |
| idempotency_keys | Prevents duplicate reservation requests |

### Seat Reservation Model

A physical seat belongs to a venue, while an event seat represents the availability and price of that physical seat for a particular event.

This separation allows the same venue to host multiple events with independent seat inventory.

## ⚙️ Reservation Engine

The reservation engine is the core component of this project.

### 1. Reservation Creation

When a user selects seats:

1. Begin a database transaction.
2. Claim the idempotency key.
3. Lock the requested event seats using `SELECT ... FOR UPDATE`.
4. Validate seat availability.
5. Create a pending reservation.
6. Mark the selected seats as reserved.
7. Set a reservation expiration time.
8. Store the idempotency response.
9. Commit the transaction.

### 2. Preventing Double Booking

PostgreSQL row-level locking is used to prevent multiple transactions from reserving the same seat simultaneously.

```sql
SELECT id, venue_seat_id, status
FROM event_seats
WHERE event_id = $1
  AND venue_seat_id = ANY($2::UUID[])
ORDER BY id
FOR UPDATE;
```

Concurrent transactions attempting to lock the same seats must wait for the existing transaction to finish.

### 3. Reservation Expiration

Reservations have a limited holding period.

A background worker periodically identifies expired pending reservations and releases their seats.

```sql
SELECT id
FROM reservations
WHERE status = 'pending'
  AND expires_at <= clock_timestamp()
ORDER BY expires_at
LIMIT 1
FOR UPDATE SKIP LOCKED;
```

`SKIP LOCKED` allows multiple workers to process different reservations without waiting for rows already locked by another worker.

### 4. Idempotency

The reservation service supports idempotency to protect against duplicate requests caused by retries or network failures.

The system uses:

- User ID
- Idempotency key
- Request payload hash
- Stored response data

The same key and same request return the original response. Reusing the key with a different request payload is rejected.

### 5. Reservation Cancellation

A reservation can be cancelled while it is pending and has not expired.

The cancellation process:

1. Locks the reservation.
2. Validates ownership and status.
3. Checks expiration.
4. Releases associated seats.
5. Updates reservation status to `cancelled`.

### 6. Reservation Confirmation

After successful payment verification, the reservation can be confirmed.

The confirmation process:

1. Locks the reservation.
2. Validates ownership, status, and expiration.
3. Checks the expected reserved seat count.
4. Updates seats from `reserved` to `sold`.
5. Updates reservation status to `confirmed`.

All database state changes must happen inside one transaction.

## 🔐 Payment Architecture (Planned)

Payment processing will be integrated through a payment gateway webhook.

The planned workflow:

1. User initiates payment.
2. Payment gateway processes the transaction.
3. Webhook handler receives the payment event.
4. Verify webhook signature and payment details.
5. Apply webhook idempotency.
6. Confirm the associated reservation.
7. Reconcile or refund payments when reservations have already expired.

Payment integration and webhook processing are not yet implemented.

## 🐳 Running Locally

### Prerequisites

- Node.js
- npm
- Docker
- Docker Compose
- Git

### 1. Clone the repository

```bash
git clone https://github.com/rahulchinnu3004/ticketMaster.git

cd ticketMaster
```

### 2. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env
```

Configure your database credentials and application settings in `.env`.

Never commit your actual `.env` file.

### 3. Start infrastructure

```bash
docker compose up -d
```

### 4. Install backend dependencies

```bash
cd apps/api
npm install
```

### 5. Configure the database

Ensure the database schema and migrations are applied before running the application.

Refer to the migration files under:

```text
database/migrations/
```

### 6. Start the backend

Use the development script configured in `apps/api/package.json`.

## 🧪 Testing

The project uses a separate PostgreSQL test database:

```text
ticketmaster_test
```

The test environment is configured independently from the development database.

Planned integration tests include:

- Concurrent reservation attempts
- Duplicate idempotency requests
- Multi-seat reservation rollback
- Reservation expiration
- Cancellation versus expiration
- Confirmation versus expiration

## 🗺️ Development Roadmap

### Phase 1 — Infrastructure and Database

- [x] Project initialization
- [x] Docker infrastructure
- [x] PostgreSQL setup
- [x] Initial database design

### Phase 2 — Reservation Engine

- [x] Reservation creation
- [x] Database transactions and row locking
- [x] Idempotency implementation
- [x] Reservation expiration worker
- [x] Graceful worker shutdown
- [x] Reservation retrieval
- [x] Reservation cancellation
- [x] Reservation confirmation
- [ ] Integration and concurrency testing

### Phase 3 — Payment System

- [ ] Payment gateway integration
- [ ] Payment database schema
- [ ] Webhook handling
- [ ] Webhook idempotency
- [ ] Payment reconciliation and refunds

### Phase 4 — Backend APIs

- [ ] Authentication and authorization
- [ ] User APIs
- [ ] Event APIs
- [ ] Venue APIs
- [ ] Seat availability APIs

### Phase 5 — Frontend

- [ ] React application
- [ ] Event listing
- [ ] Event details
- [ ] Interactive seat selection
- [ ] Checkout workflow
- [ ] Booking confirmation

### Phase 6 — Scalability and Production

- [ ] Redis caching
- [ ] Waiting room and queue management
- [ ] Search integration
- [ ] Rate limiting
- [ ] Monitoring and observability
- [ ] High availability and deployment

## 🎯 Engineering Goals

This project is intended to explore and implement real-world backend engineering challenges:

- Database concurrency control
- ACID transactions
- Distributed system fundamentals
- Idempotent API design
- Background job processing
- Race condition prevention
- Database indexing and query optimization
- Fault tolerance and graceful shutdown
- Scalable system architecture

## 📌 Project Status

**Currently in development.**

The initial reservation engine and reservation lifecycle services have been implemented. Integration testing, payment processing, frontend development, and production scalability features are pending.

## 👨‍💻 Author

Developed as a hands-on system design and backend engineering project.

**GitHub:** [rahulchinnu3004](https://github.com/rahulchinnu3004)

---

⭐ If you find this project interesting, feel free to explore the repository.
