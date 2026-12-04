import { Router } from "express";
import { bookingController } from "./booking.controller";
import authMiddleware from "../../middleware/auth.middleware";
import { User_Role } from "../../types/role.type";

const router = Router()
      router.post("/", authMiddleware(User_Role.organizer, User_Role.attendee), bookingController.bookEventTickets);
      router.get("/", authMiddleware(User_Role.organizer, User_Role.attendee), bookingController.getBookingsUser);
      router.patch("/:id/cancel", authMiddleware(User_Role.organizer, User_Role.attendee), bookingController.cancelBooking);

export const bookingRouter = router;