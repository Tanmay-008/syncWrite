import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";

export const app = express();

app.use(cors({
    origin: [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000",
        "https://syncwrite.tanmayshirbhayye.tech",
    ],
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.use(cookieParser());

import { router } from "./routes/documnets.routes";
import userRouter from "./routes/user.routes";
import { errorHandler } from "./utils/error.middleware";
import agentRouter from "./routes/agent.routes";

app.use("/api/v1/documents", router);
app.use("/api/v1/user", userRouter);
app.use("/api/v1/agent", agentRouter);

app.use(errorHandler);