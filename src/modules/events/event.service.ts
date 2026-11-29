import { pool } from "../../config/db";
import type { IEvent } from "./event.interface";

const createEventIntoDB = async (payload: IEvent, organizerId: string) => {
    const { title, description, category, date, location, total_seats, price } = payload;

    const checkOrganizer = await pool.query(`
        SELECT * FROM users 
        WHERE id = $1 
        AND role = 'organizer'
    `, [organizerId]);

    if (checkOrganizer.rowCount === 0) {
        throw new Error("Invalid organizer ID");
    }

    const result = await pool.query(`
        INSERT INTO events ( title, description, category, date, location, total_seats, available_seats, price, organizer_id )
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
        RETURNING *
    `, [title, description, category, date, location, total_seats, price, organizerId]);
    return result;
};

const getAllEventsFromDB = async () => {
    const result = await pool.query(`
        SELECT * FROM events
    `)
    return result;
};

const getSingleEventFromDB = async (id: string) => {
    const result = await pool.query(`
        SELECT events.*, json_build_object('id', users.id, 'name', users.name, 'email', users.email) AS organizer
        FROM events
        JOIN users ON users.id = events.organizer_id
        WHERE events.id = $1;
    `, [id])
    return result;
};

const updateEventFromDB = async (payload: Partial<IEvent>, organizerId: string) => {
    const { title, description, category, date, location, total_seats, price } = payload;

    let available_seats: number | null = null;

    // if (total_seats !== undefined) {
    //     const soldRes = await pool.query(`
    //         SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
    //         FROM bookings
    //         WHERE event_id = $1 AND status = 'confirmed'
    //     `,[id])

    //     const sold = soldRes.rows[0].sold;
    //     if (total_seats < sold) {
    //         const err: any = new Error(`
    //             Cannot set total_seats to ${total_seats}: ${sold} already sold
    //         `);
    //         err.status = 400;
    //         throw err;
    //     }

    //     available_seats = total_seats - sold;
    // }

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

        WHERE organizer_id = $9
        RETURNING *
    `, [title ?? null, 
        description ?? null, 
        category ?? null, 
        date ?? null,
        location ?? null, 
        total_seats ?? null,
        available_seats,
        price ?? null,
        organizerId
        ]);

    return result;
};

export const eventService = {
    createEventIntoDB,
    getAllEventsFromDB,
    getSingleEventFromDB,
    updateEventFromDB
}