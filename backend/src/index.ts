import "reflect-metadata";
import express from "express";
import cors from "cors";
import importRoutes from "./routes/import.routes"; // no .ts
import { AppDataSource } from "./config/data-source"; // no .ts

const app = express();

app.use(cors());
app.use(express.json());

AppDataSource.initialize()
  .then(() => console.log("DB Connected ✅"))
  .catch((err: any) => console.error("DB Connection Error:", err));

app.use("/api/import", importRoutes);

app.get("/", (req, res) => {
  res.send("Delta Port API is running");
});

app.listen(5000, () => {
  console.log("Server running at http://localhost:5000");
});