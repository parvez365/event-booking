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

const getBookingsUserFromDB = async (bookingId: number) => {
    const result = await pool.query(`
        SELECT b.id, json_build_object('id', e.id,'title', e.title, 'date', e.date,'location', e.location) AS events,
               b.tickets_booked,  b.total_price, b.status,b.created_at FROM bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.id = $1
    `, [bookingId])
    return result;
};

const cancelBookingFromDB = async (userId: number, bookingId: number ) => {
    console.log("user",userId);
    
    const bookingResult = await pool.query(`
        SELECT * FROM bookings 
        WHERE id = $1
    `, [bookingId]);
    console.log(bookingResult);

    if (bookingResult.rows.length === 0) {
        const err: any = new Error('Booking not found !');
        err.status = 404;
        throw err;
    }

    const booking = bookingResult.rows[0];

    if (booking.attendee_id !== userId) {
        const err: any = new Error('You are not allowed to cancel this booking');
        err.status = 403;
        throw err;
    }
    
    if (booking.status === 'cancelled') {
        const err: any = new Error('Booking is already cancelled');
        err.status = 409;
        throw err;
    }

    const eventResult = await pool.query(`
        SELECT * FROM events 
        WHERE id = $1
    `, [booking.event_id]);

    if (eventResult.rows.length === 0) {
        const err: any = new Error('Event not found');
        err.status = 404;
        throw err;
    }

    const event = eventResult.rows[0];

    if (new Date(event.date) <= new Date()) {
        const err: any = new Error('Cannot cancel a booking after the event has started');
        err.status = 400;
        throw err;
    }

    const cancelledBooking = await pool.query(`
        UPDATE bookings
        SET status = 'cancelled'
        WHERE id = $1
        RETURNING *
    `, [bookingId]);

    await pool.query(`
        UPDATE events
        SET available_seats = available_seats + $1
        WHERE id = $2
    `, [booking.tickets_booked, booking.event_id]);

    return cancelledBooking;
};

export const bookingService = {
    bookEventTicketsIntoDB,
    getBookingsUserFromDB,
    cancelBookingFromDB
}