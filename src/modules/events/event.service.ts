import { pool } from "../../config/db";
import type { IEvent } from "./event.interface";

const createEventIntoDB = async (payload: IEvent, organizerIdFromDC: number) => {
    const { title, description, category, date, location, total_seats, price } = payload;

    const checkOrganizer = await pool.query(`
        SELECT * FROM users 
        WHERE id = $1 AND role = 'organizer'
    `, [organizerIdFromDC]);

    if (checkOrganizer.rowCount === 0) {
        const err: any = new Error("User is not an organizer !");
        err.status = 403;
        throw err;
    }

    const result = await pool.query(`
        INSERT INTO events ( title, description, category, date, location, total_seats, available_seats, price, organizer_id )
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
        RETURNING *
    `, [title, description, category, date, location, total_seats, price, organizerIdFromDC]);
    return result;
};

const getAllEventsFromDB = async () => {
    const result = await pool.query(`
        SELECT * FROM events
    `)
    return result;
};

const getSingleEventFromDB = async (eventPrmId: string) => {
    const result = await pool.query(`
        SELECT e.id, e.title, e.description, e.category, e.date, e.location, e.total_seats, e.available_seats, e.price, e.organizer_id,
                json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer, e.created_at, e.updated_at FROM events e
        JOIN users u ON u.id = e.organizer_id
        WHERE e.id = $1
    `, [eventPrmId])
    return result;
};

const updateEventFromDB = async (payload: Partial<IEvent>, organizerIdFromDC: number) => {
    const { id, title, description, category, date, location, total_seats, price } = payload;

    const eventRes = await pool.query(`
        SELECT organizer_id FROM events 
        WHERE id = $1
    `, [id]);

    if (eventRes.rowCount === 0) {
        const err: any = new Error("Event not found!");
        err.status = 404;
        throw err;
    }

    if (eventRes.rows[0].organizer_id !== organizerIdFromDC) {
        const err: any = new Error("Not the owner of this event!");
        err.status = 403;
        throw err;
    }

    const hasAnyField = [
        title, description, category, date, location, total_seats, price,
    ].some((v) => v !== undefined);

    if (!hasAnyField) {
        const err: any = new Error("Fields is empty to update !");
        err.status = 400;
        throw err;
    }

    let available_seats: number | null = null;

    if (total_seats !== undefined) {
        const soldRes = await pool.query(`
            SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold FROM bookings
            WHERE event_id = $1 
            AND status = 'confirmed'
        `, [id])
        const sold = soldRes.rows[0].sold;

        if (total_seats < sold) {
            const err: any = new Error(`Cannot set total_seats to ${total_seats}: ${sold} already sold`);
            err.status = 409;
            throw err;
        }
        available_seats = total_seats - sold;
    }

    const result = await pool.query(`
        UPDATE events
        SET title           = COALESCE($1, title),
            description     = COALESCE($2, description),
            category        = COALESCE($3, category),
            date            = COALESCE($4, date),
            location        = COALESCE($5, location),
            total_seats     = COALESCE($6, total_seats),
            available_seats = COALESCE($7, available_seats),
            price           = COALESCE($8, price),
            updated_at      = NOW()

        WHERE id = $9 AND organizer_id = $10
        RETURNING *
    `, [title ?? null,
    description ?? null,
    category ?? null,
    date ?? null,
    location ?? null,
    total_seats ?? null,
        available_seats,
    price ?? null,
        id, organizerIdFromDC]);

    return result;
};

const deleteEventFromDB = async (eventPrmId: string, organizerIdFromDC: number) => {

    const event = await pool.query(`
        SELECT organizer_id FROM events
        WHERE id = $1
    `, [eventPrmId])

    if (event.rowCount === 0) {
        const err: any = new Error("Event not found !");
        err.status = 404;
        throw err;
    }

    if (event.rows[0].organizer_id !== organizerIdFromDC) {
        const err: any = new Error("Not the owner of this event !");
        err.status = 403;
        throw err;
    }

    const confirmed = await pool.query(`
        SELECT 1 FROM bookings 
        WHERE event_id = $1 AND status = 'confirmed' 
        LIMIT 1
    `, [eventPrmId]);

    if (confirmed.rows.length > 0) {
        const err: any = new Error("Event has confirmed bookings !");
        err.status = 401;
        throw err;
    }

    const result = await pool.query(`
        DELETE FROM events 
        WHERE id = $1
    `, [eventPrmId]);

    return result;
};

export const eventService = {
    createEventIntoDB,
    getAllEventsFromDB,
    getSingleEventFromDB,
    updateEventFromDB,
    deleteEventFromDB
}