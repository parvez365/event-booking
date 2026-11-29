import type { Request, Response } from "express";
import { bookingService } from "./booking.service";

const bookEventTickets = async (req: Request, res: Response) => {
    try {
        const result = await bookingService.bookEventTicketsIntoDB()

        res.status(200).json({
            success: true,
            message: "Ticket booked successfully !",
            // data: Result.rows[0]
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