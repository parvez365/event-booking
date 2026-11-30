import type { Request, Response } from "express";
import { bookingService } from "./booking.service";

const bookEventTickets = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id as number);

        res.status(201).json({
            success: true,
            message: "Ticket booked successfully !",
            data: result.rows[0]
        })
    } catch (error: any) {
        res.status(400).json({
            success: false,
            message: error?.message,
            error: error
        })
    }
}

export const bookingController = {
    bookEventTickets
}