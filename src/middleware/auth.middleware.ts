import type { NextFunction, Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";

import config from "../config/env";
import { pool } from "../config/db";
import type { Role } from "../types/role.type";
import sendResponse from "../utils/sendResponse";


const authMiddleware = (...roles: Role[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers.authorization;
            if (!authHeader) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: "Unauthorized access !"
                })
            };

            const decode = jwt.verify(authHeader, config.access_secret) as JwtPayload;

            const user = await pool.query(`
                SELECT * FROM users 
                WHERE id = $1
            `, [decode.id]);

            if (user.rowCount === 0) {
                return sendResponse(res, {
                    statusCode: 404,
                    success: false,
                    message: "User not found !"
                })
            };

            if (!user.rows[0].is_active) {
                return sendResponse(res, {
                    statusCode: 403,
                    success: false,
                    message: "User not verified !"
                })
            };

            if (roles.length && !roles.includes(user.rows[0].role)) {
                return sendResponse(res, {
                    statusCode: 403,
                    success: false,
                    message: "You are not authorized to access this route !"
                })
            }
            req.user = decode;
            next();

        } catch (error) {
            if (error instanceof jwt.TokenExpiredError) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: "Token expired !",
                })
            }

            if (error instanceof jwt.JsonWebTokenError) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: "Invalid token !",
                })
            }
            next(error);
        }
    };
}

export default authMiddleware;