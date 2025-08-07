const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const helmet = require("helmet");
const morgan = require("morgan");

// Load environment variables
dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(helmet());
app.use(morgan("combined"));
app.use(
  cors({
    origin: "http://localhost:3000", // Your Next.js app
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.get("/", (req, res) => {
  res.json({
    message: "AI Chat Backend with Streaming",
    version: "1.0.0",
    features: ["streaming", "multi-model", "real-time"],
  });
});

// Import chat routes (we'll create this next)
const chatRoutes = require("./routes/chat");
app.use("/api", chatRoutes);

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Express server running on http://localhost:${PORT}`);
  console.log(`🔥 Ready for streaming responses!`);
});
