import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

import config from "../config/env";
import { pool } from "../config/db";
import type { Role } from "../types/role.type";


const authMiddleware = (...roles: Role[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized access !"
                });
            }

            const decode = jwt.verify(authHeader, config.access_secret) as JwtPayload;
            
            const user = await pool.query(`
                SELECT * FROM users 
                WHERE id = $1
            `, [decode.id]);

            if (user.rowCount === 0) {
                return res.status(404).json({
                    success: false,
                    message: "User not found !"
                });
            }

            if (!user.rows[0].is_active) {
                return res.status(403).json({
                    success: false,
                    message: "User not verified !"
                });
            }

            if (roles.length && !roles.includes(user.rows[0].role)) {
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to access this route !"
                });
            }

            req.user = decode;
            next();
        } catch (error) {
            if (error instanceof jwt.TokenExpiredError) {
                return res.status(401).json({
                    success: false,
                    message: "Token expired"
                });
            }
            if (error instanceof jwt.JsonWebTokenError) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid token"
                });
            }
            next(error);
        }
    };
}

export default authMiddleware;