import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { IUser } from "./auth.interface";
import { pool } from '../../config/db';
import config from "../../config/env";

const signupUserIntoDB = async (payload: IUser) => {
    const { name, email, password, role } = payload;
    const hashPassword = await bcrypt.hash(password, 10)

    const existingEmail = await pool.query(`
        SELECT * FROM users
        WHERE email = $1
    `, [email])

    if (existingEmail.rowCount) {
        throw new Error("Email already registered !")
    }

    if (role && !['attendee', 'organizer'].includes(role)) {
        throw new Error("Invalid role. Allowed: attendee, organizer !")
    }

    const result = await pool.query(`
        INSERT INTO users (name, email, password, role)
        VALUES ($1, $2, $3, COALESCE( $4, 'attendee' ))
        RETURNING *
    `, [name, email.trim().toLocaleLowerCase(), hashPassword, role])
    delete result.rows[0].password;
    return result;
};

const loginUserFromDB = async (payload: { email: string, password: string }) => {
    const { email, password } = payload;

    const user = await pool.query(`
        SELECT * FROM users
        WHERE email = $1 
    `, [email])

    if (user.rowCount === 0) {
        throw new Error("Invalid credentials!!");
    }

    const matchPassword = await bcrypt.compare(password, user.rows[0].password);
    if (!matchPassword) {
        throw new Error("Invalid password !");
    }

    if (!user.rows[0].is_active) {
        throw new Error("Account is inactive !");
    }

    const jwtPayload = {
        id: user.rows[0].id,
        name: user.rows[0].name,
        email: user.rows[0].email,
        role: user.rows[0].role,
    };

    const accessToken = jwt.sign(jwtPayload, config.access_secret, { expiresIn: "1d" })

    delete user.rows[0].password;
    return { accessToken, user: user.rows[0] };
};

export const authService = {
    signupUserIntoDB,
    loginUserFromDB
}