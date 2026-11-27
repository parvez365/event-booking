import { Pool } from 'pg';
import config from './env';

export const pool = new Pool({
    connectionString: config.connectionString
});

export const initDB = async () => {
    const time = new Date().toLocaleString()
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                is_active BOOLEAN DEFAULT true,

                role VARCHAR(20) NOT NULL DEFAULT 'attendee'
                     CHECK (role IN ('attendee', 'organizer')),

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `)

        await pool.query(`
            CREATE TABLE IF NOT EXISTS events (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category VARCHAR(150) NOT NULL,
                date TIMESTAMP NOT NULL,
                location TEXT NOT NULL,

                total_seats INT NOT NULL CHECK (total_seats > 0),
                available_seats INT NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats) DEFAULT total_seats,
                price NUMERIC(10,2) NOT NULL CHECK (price >= 0),

                organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
        console.log(`Database connected on: ${time} `)
    } catch (error) {
        console.error(error)
    }
}