import type { Request, Response } from "express";
import { userService } from "./user.service";


const userCreate = async (req: Request, res: Response) => {
    try {
        const result = await userService.userCreateIntoDB(req.body);

        res.status(201).json({
            success: true,
            message: "User created successfully !",
            data: result
        })
    } catch (error: any) {
        res.status(500).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
}

export const userController = {
    userCreate
}