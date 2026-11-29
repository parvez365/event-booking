import { pool } from "../../config/db";

const bookEventTicketsIntoDB = async () => {
    const result = await pool.query(`
        
    `)
    return result;
};

export const bookingService = {
    bookEventTicketsIntoDB
}