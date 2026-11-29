import { Router } from "express";
import { bookingController } from "./booking.controller";
import authMiddleware from "../../middleware/auth.middleware";
import { User_Role } from "../../types/role.type";

const router = Router()
      router.post("/", authMiddleware(User_Role.organizer, User_Role.attendee), bookingController.bookEventTickets)

export const bookingRouter = router;