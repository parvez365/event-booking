import app from "./app";
import { initDB } from "./config/db";
import config from "./config/env";

const serverConnect = () => {
    try {
        initDB()
        app.listen(config.port, () => {
            console.log(`Server running on PORT: ${config.port}`)
        });
    } catch (error) {
        console.error("Failed to connect server", error)
    }
}

serverConnect();