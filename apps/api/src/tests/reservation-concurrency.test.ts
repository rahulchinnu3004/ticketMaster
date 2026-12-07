const results = await Promise.allSettled([
    createReservation(userA, eventId, [seatId], keyA),
    createReservation(userB, eventId, [seatId], keyB)
]);