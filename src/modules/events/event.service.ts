import { pool } from "../../config/db";
import type { IEvent } from "./event.interface";

const createEventIntoDB = async (payload: IEvent, organizerId: string) => {
    const { title, description, category, date, location, total_seats, available_seats, price } = payload;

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
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *
    `, [title, description, category, date, location, total_seats, available_seats, price, organizerId]);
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

export const eventService = {
    createEventIntoDB,
    getAllEventsFromDB,
    getSingleEventFromDB
}