
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/app.ts
var import_express4 = __toESM(require("express"), 1);
var import_cors = __toESM(require("cors"), 1);

// src/modules/auth/auth.route.ts
var import_express = require("express");

// src/modules/auth/auth.service.ts
var import_bcryptjs = __toESM(require("bcryptjs"), 1);
var import_jsonwebtoken = __toESM(require("jsonwebtoken"), 1);

// src/config/db.ts
var import_pg = require("pg");

// src/config/env.ts
var import_dotenv = __toESM(require("dotenv"), 1);
var import_path = __toESM(require("path"), 1);
import_dotenv.default.config({
  path: import_path.default.join(process.cwd(), ".env")
});
var config = {
  port: process.env.PORT,
  connectionString: process.env.DATABASE_URL,
  access_secret: process.env.ACCESS_SECRET
};
var env_default = config;

// src/config/db.ts
var pool = new import_pg.Pool({
  connectionString: env_default.connectionString
});
var initDB = async () => {
  const time = (/* @__PURE__ */ new Date()).toLocaleString();
  try {
    await pool.query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                is_active BOOLEAN DEFAULT true,
                role VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    await pool.query(`
            CREATE TABLE IF NOT EXISTS events (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category VARCHAR(150) NOT NULL,
                date TIMESTAMP NOT NULL,
                location TEXT NOT NULL,

                total_seats INT NOT NULL CHECK (total_seats > 0),
                available_seats INT NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
                price NUMERIC(10,2) NOT NULL CHECK (price >= 0),

                organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    await pool.query(`
            CREATE OR REPLACE FUNCTION set_initial_available_seats()
            RETURNS TRIGGER AS $$
            BEGIN
                NEW.available_seats := NEW.total_seats;
                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;
        `);
    await pool.query(`
            DROP TRIGGER IF EXISTS trg_events_set_initial_seats ON events;
            CREATE TRIGGER trg_events_set_initial_seats
            BEFORE INSERT ON events
            FOR EACH ROW
            EXECUTE FUNCTION set_initial_available_seats();
        `);
    await pool.query(`
            CREATE TABLE IF NOT EXISTS bookings (
                id SERIAL PRIMARY KEY,
                event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
                attendee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                tickets_booked INT NOT NULL CHECK (tickets_booked > 0),
                total_price NUMERIC(10,2) NOT NULL CHECK (total_price >= 0),
                status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
                
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
    console.log(`Database connected on: ${time} `);
  } catch (error) {
    console.error(error);
  }
};

// src/modules/auth/auth.service.ts
var signupUserIntoDB = async (payload) => {
  const { name, email, password, role } = payload;
  const hashPassword = await import_bcryptjs.default.hash(password, 10);
  const existingEmail = await pool.query(`
        SELECT * FROM users
        WHERE email = $1
    `, [email]);
  if (existingEmail.rowCount) {
    const err = new Error("Email already registered !");
    err.status = 409;
    throw err;
  }
  if (role && !["attendee", "organizer"].includes(role)) {
    const err = new Error("Invalid role. Allowed: attendee, organizer !");
    err.status = 400;
    throw err;
  }
  const result = await pool.query(`
        INSERT INTO users (name, email, password, role)
        VALUES ($1, $2, $3, COALESCE( $4, 'attendee' ))
        RETURNING *
    `, [name, email.trim().toLocaleLowerCase(), hashPassword, role]);
  delete result.rows[0].password;
  return result;
};
var loginUserFromDB = async (payload) => {
  const { email, password } = payload;
  const user = await pool.query(`
        SELECT * FROM users
        WHERE email = $1 
    `, [email]);
  if (user.rowCount === 0) {
    const err = new Error("Invalid credentials !");
    err.status = 401;
    throw err;
  }
  const matchPassword = await import_bcryptjs.default.compare(password, user.rows[0].password);
  if (!matchPassword) {
    const err = new Error("Invalid password !");
    err.status = 401;
    throw err;
  }
  if (!user.rows[0].is_active) {
    const err = new Error("Account is inactive !");
    err.status = 401;
    throw err;
  }
  const jwtPayload = {
    id: user.rows[0].id,
    name: user.rows[0].name,
    email: user.rows[0].email,
    role: user.rows[0].role
  };
  const accessToken = import_jsonwebtoken.default.sign(jwtPayload, env_default.access_secret, { expiresIn: "1d" });
  delete user.rows[0].password;
  return { accessToken, user: user.rows[0] };
};
var authService = {
  signupUserIntoDB,
  loginUserFromDB
};

// src/modules/auth/auth.controller.ts
var signupUser = async (req, res) => {
  try {
    const result = await authService.signupUserIntoDB(req.body);
    res.status(201).json({
      success: true,
      message: "User registered successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var loginUser = async (req, res) => {
  try {
    const result = await authService.loginUserFromDB(req.body);
    res.status(200).json({
      success: true,
      message: "User login successfully !",
      data: result
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var authController = {
  signupUser,
  loginUser
};

// src/modules/auth/auth.route.ts
var router = (0, import_express.Router)();
router.post("/signup", authController.signupUser);
router.post("/login", authController.loginUser);
var authRouter = router;

// src/modules/events/event.route.ts
var import_express2 = require("express");

// src/modules/events/event.service.ts
var createEventIntoDB = async (payload, organizerId) => {
  const { title, description, category, date, location, total_seats, price } = payload;
  const checkOrganizer = await pool.query(`
        SELECT * FROM users 
        WHERE id = $1 AND role = 'organizer'
    `, [organizerId]);
  if (checkOrganizer.rowCount === 0) {
    const err = new Error("User is not an organizer !");
    err.status = 403;
    throw err;
  }
  const result = await pool.query(`
        INSERT INTO events ( title, description, category, date, location, total_seats, available_seats, price, organizer_id )
        VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
        RETURNING *
    `, [title, description, category, date, location, total_seats, price, organizerId]);
  return result;
};
var getAllEventsFromDB = async () => {
  const result = await pool.query(`
        SELECT * FROM events
    `);
  return result;
};
var getSingleEventFromDB = async (id) => {
  const result = await pool.query(`
        SELECT events.*, json_build_object('id', users.id, 'name', users.name, 'email', users.email) AS organizer FROM events
        JOIN users ON users.id = events.organizer_id
        WHERE events.id = $1;
    `, [id]);
  return result;
};
var updateEventFromDB = async (payload, organizerId) => {
  const { id, title, description, category, date, location, total_seats, price } = payload;
  let available_seats = null;
  if (total_seats !== void 0) {
    const soldRes = await pool.query(`
            SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold FROM bookings
            WHERE event_id = $1 
            AND status = 'confirmed'
        `, [id]);
    const sold = soldRes.rows[0].sold;
    if (total_seats < sold) {
      const err = new Error(`Cannot set total_seats to ${total_seats}: ${sold} already sold`);
      err.status = 401;
      throw err;
    }
    available_seats = total_seats - sold;
  }
  const result = await pool.query(`
        UPDATE events
        SET title           = COALESCE($1, title),
            description     = COALESCE($2, description),
            category        = COALESCE($3, category),
            date            = COALESCE($4, date),
            location        = COALESCE($5, location),
            total_seats     = COALESCE($6, total_seats),
            available_seats = COALESCE($7, available_seats),
            price           = COALESCE($8, price),
            updated_at      = NOW()

        WHERE organizer_id = $9
        RETURNING *
    `, [
    title ?? null,
    description ?? null,
    category ?? null,
    date ?? null,
    location ?? null,
    total_seats ?? null,
    available_seats,
    price ?? null,
    organizerId
  ]);
  return result;
};
var deleteEventFromDB = async (id, organizerId) => {
  const event = await pool.query(`
        SELECT organizer_id FROM events
        WHERE id = $1
    `, [id]);
  if (event.rowCount === 0) {
    const err = new Error("Event not found !");
    err.status = 404;
    throw err;
  }
  if (event.rows[0].organizer_id !== organizerId) {
    const err = new Error("Not the owner of this event !");
    err.status = 403;
    throw err;
  }
  const confirmed = await pool.query(`
        SELECT 1 FROM bookings 
        WHERE event_id = $1 AND status = 'confirmed' 
        LIMIT 1
    `, [id]);
  if (confirmed.rows.length > 0) {
    const err = new Error("Event has confirmed bookings !");
    err.status = 401;
    throw err;
  }
  const result = await pool.query(`
        DELETE FROM events 
        WHERE id = $1
    `, [id]);
  return result;
};
var eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventFromDB,
  deleteEventFromDB
};

// src/modules/events/event.controller.ts
var createEvent = async (req, res) => {
  try {
    const result = await eventService.createEventIntoDB(req.body, req.user?.id);
    res.status(201).json({
      success: true,
      message: "Event create successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var getAllEvents = async (req, res) => {
  try {
    const result = await eventService.getAllEventsFromDB();
    res.status(200).json({
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var getSingleEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await eventService.getSingleEventFromDB(id);
    if (result.rowCount === 0) {
      res.status(404).json({
        success: false,
        message: "Event not found !"
      });
    }
    res.status(200).json({
      success: true,
      message: "Event retrieved successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var updateEvent = async (req, res) => {
  try {
    const result = await eventService.updateEventFromDB(req.body, req.user?.id);
    if (result.rowCount === 0) {
      res.status(404).json({
        success: false,
        message: "Event not found !"
      });
    }
    res.status(200).json({
      success: true,
      message: "Event update successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await eventService.deleteEventFromDB(id, req.user?.id);
    if (result.rowCount === 0) {
      res.status(404).json({
        success: false,
        message: "Event not found !"
      });
    }
    res.status(200).json({
      success: true,
      message: "Event deleted successfully !"
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent
};

// src/middleware/auth.middleware.ts
var import_jsonwebtoken2 = __toESM(require("jsonwebtoken"), 1);
var authMiddleware = (...roles) => {
  return async (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({
          success: false,
          message: "Unauthorized access !"
        });
      }
      const decode = import_jsonwebtoken2.default.verify(authHeader, env_default.access_secret);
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
      if (error instanceof import_jsonwebtoken2.default.TokenExpiredError) {
        return res.status(401).json({
          success: false,
          message: "Token expired"
        });
      }
      if (error instanceof import_jsonwebtoken2.default.JsonWebTokenError) {
        return res.status(401).json({
          success: false,
          message: "Invalid token"
        });
      }
      next(error);
    }
  };
};
var auth_middleware_default = authMiddleware;

// src/types/role.type.ts
var User_Role = {
  organizer: "organizer",
  attendee: "attendee"
};

// src/modules/events/event.route.ts
var router2 = (0, import_express2.Router)();
router2.post("/", auth_middleware_default(User_Role.organizer), eventController.createEvent);
router2.get("/", eventController.getAllEvents);
router2.get("/:id", eventController.getSingleEvent);
router2.put("/:id", auth_middleware_default(User_Role.organizer), eventController.updateEvent);
router2.delete("/:id", auth_middleware_default(User_Role.organizer), eventController.deleteEvent);
var eventRouter = router2;

// src/modules/bookings/booking.route.ts
var import_express3 = require("express");

// src/modules/bookings/booking.service.ts
var bookEventTicketsIntoDB = async (payload, userId) => {
  const { event_id, tickets_booked } = payload;
  const eventResult = await pool.query(`
        SELECT id, organizer_id, price, available_seats, date FROM events
        WHERE id = $1 FOR UPDATE
    `, [event_id]);
  const event = eventResult.rows[0];
  if (!event) {
    const err = new Error("Event not found !");
    err.status = 404;
    throw err;
  }
  if (event.organizer_id === userId) {
    const err = new Error("Organizers cannot booking own events !");
    err.status = 403;
    throw err;
  }
  if (new Date(event.date) < /* @__PURE__ */ new Date()) {
    const err = new Error("Event date already passed !");
    err.status = 401;
    throw err;
  }
  if (event.available_seats < tickets_booked) {
    const err = new Error("Insufficient seats available !");
    err.status = 401;
    throw err;
  }
  const total_price = Number(event.price) * tickets_booked;
  await pool.query(`
        UPDATE events
        SET available_seats = COALESCE(available_seats - $1, 0),
            updated_at = NOW()
        WHERE id = $2
    `, [tickets_booked, event_id]);
  const bookingResult = await pool.query(`
        INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
        VALUES ($1, $2, $3, $4, 'confirmed')
        RETURNING *
    `, [event_id, userId, tickets_booked, total_price]);
  return bookingResult;
};
var getBookingsUserFromDB = async () => {
  const result = await pool.query(`
        SELECT b.id, json_build_object('id', e.id,'title', e.title, 'date', e.date,'location', e.location) AS event,
               b.tickets_booked,  b.total_price, b.status,b.created_at FROM bookings b
        JOIN events e ON e.id = b.event_id
        WHERE b.user_id = $1
        ORDER BY b.created_at DESC
    `);
  return result;
};
var bookingService = {
  bookEventTicketsIntoDB,
  getBookingsUserFromDB
};

// src/modules/bookings/booking.controller.ts
var bookEventTickets = async (req, res) => {
  try {
    const result = await bookingService.bookEventTicketsIntoDB(req.body, req.user?.id);
    res.status(201).json({
      success: true,
      message: "Ticket booked successfully !",
      data: result.rows[0]
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var getBookingsUser = async (req, res) => {
  try {
    const request = await bookingService.getBookingsUserFromDB();
    res.status(200).json({
      success: true,
      message: "Bookings retrieved successfully !",
      data: request.rows[0]
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      message: error?.message,
      error
    });
  }
};
var bookingController = {
  bookEventTickets,
  getBookingsUser
};

// src/modules/bookings/booking.route.ts
var router3 = (0, import_express3.Router)();
router3.post("/", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.bookEventTickets);
router3.get("/", auth_middleware_default(User_Role.organizer, User_Role.attendee), bookingController.getBookingsUser);
var bookingRouter = router3;

// src/middleware/error.middleware.ts
var globalErrorHandler = ((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: err.message || "Internal Server Error"
  });
});
var error_middleware_default = globalErrorHandler;

// src/middleware/logger.middleware.ts
var import_fs = __toESM(require("fs"), 1);
var logger = ((req, res, next) => {
  const logged = `
Method: ${req.method} | URL: ${req.url} | Time: ${(/* @__PURE__ */ new Date()).toLocaleString()}`;
  import_fs.default.appendFile("logger.txt", logged, (err) => {
    console.log(err);
  });
  next();
});
var logger_middleware_default = logger;

// src/app.ts
var app = (0, import_express4.default)();
var corsOptions = {
  origin: ["http://localhost:3000"],
  optionsSuccessStatus: 200
};
app.use((0, import_cors.default)(corsOptions));
app.use(import_express4.default.json());
app.use(import_express4.default.text());
app.use(import_express4.default.urlencoded({ extended: true }));
app.use(logger_middleware_default);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/events", eventRouter);
app.use("/api/v1/bookings", bookingRouter);
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "This is root route",
    author: "pz"
  });
});
app.use(error_middleware_default);
var app_default = app;

// src/server.ts
var serverConnect = () => {
  try {
    initDB();
    app_default.listen(env_default.port, () => {
      console.log(`Server running on PORT: ${env_default.port}`);
    });
  } catch (error) {
    console.error("Failed to connect server", error);
  }
};
serverConnect();
//# sourceMappingURL=server.cjs.map