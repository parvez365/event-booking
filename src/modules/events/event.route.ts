import { Router } from "express";
import { eventController } from "./event.controller";
import authMiddleware from "../../middleware/auth.middleware";
import { User_Role } from "../../types/role.type";

const router = Router();
      router.post("/", authMiddleware(User_Role.organizer), eventController.createEvent);
      router.get("/", eventController.getAllEvents);
      router.get("/:id", eventController.getSingleEvent);
      router.put("/:id", authMiddleware(User_Role.organizer), eventController.updateEvent);

export const eventRouter = router;