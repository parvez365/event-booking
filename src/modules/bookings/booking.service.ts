import { pool } from "../../config/db";
import type { IBooking } from "./booking.interface";

const bookEventTicketsIntoDB = async (payload: IBooking, userId: number) => {
    const { event_id, tickets_booked } = payload;

    const eventResult = await pool.query(`
        SELECT id, organizer_id, price, available_seats, date FROM events
        WHERE id = $1 FOR UPDATE
    `, [event_id]);

    const event = eventResult.rows[0];

    if (!event) {
        const err: any = new Error("Event not found !");
        err.status = 404;
        throw err;
    }

    if (event.organizer_id === userId) {
        const err: any = new Error("Organizers cannot booking own events !");
        err.status = 403;
        throw err;
    }

    if (new Date(event.date) < new Date()) {
        const err: any = new Error("Event date already passed !");
        err.status = 401;
        throw err;
    }

    if (event.available_seats < tickets_booked) {
        const err: any = new Error("Insufficient seats available !"); // (Sold Out)
        err.status = 401;
        throw err;
    }

    const total_price = Number(event.price) * tickets_booked;

    await pool.query(`
        UPDATE events
        SET available_seats = COALESCE(available_seats - $1, 0),
            updated_at = NOW()
        WHERE id = $2
    `, [tickets_booked, event_id]);

    const bookingResult = await pool.query(`
        INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
        VALUES ($1, $2, $3, $4, 'confirmed')
        RETURNING *
    `, [event_id, userId, tickets_booked, total_price]);

    return bookingResult;
};

export const bookingService = {
    bookEventTicketsIntoDB
}