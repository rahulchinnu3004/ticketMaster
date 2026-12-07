
import { createHash } from 'node:crypto';

export const generateRequestHash = (
    eventID: string,
    userSeats: string[]
): string => {
    const sortedSeats = [...userSeats].sort();

    const payload = JSON.stringify({
        eventId: eventID,
        seats: sortedSeats
    });

    return createHash('sha256')
        .update(payload)
        .digest('hex');
};
