/**
 * BOOK MODULE - Single-file backend for a Books Store graduation project
 * -----------------------------------------------------------------------
 * Stack: Node.js + Express + Mongoose (MongoDB)
 *
 * HOW TO RUN:
 * 1. npm install express mongoose dotenv
 * 2. Create a .env file (see .env.example) with your MONGO_URI
 * 3. node server.js
 * 4. Server runs on http://localhost:5000
 *
 * ROUTES:
 * POST    /books       -> create a new book
 * GET     /books        -> get all books
 * GET     /books/:id     -> get a single book by id
 * PATCH   /books/:id    -> update a book by id
 * DELETE  /books/:id    -> delete a book by id
 */

const express = require("express");
const mongoose = require("mongoose");
require("dotenv").config();

const app = express();

// Middleware - REQUIRED to parse JSON bodies from Postman/clients
app.use(express.json());

// -------------------------------------------------------------------
// 1. DATABASE CONNECTION
// -------------------------------------------------------------------
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/books_store_db";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch((err) => console.error("❌ MongoDB connection error:", err.message));

// -------------------------------------------------------------------
// 2. MONGOOSE MODEL - Book
// -------------------------------------------------------------------
const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Book title is required"],
      trim: true,
    },
    author: {
      type: String,
      required: [true, "Author name is required"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      required: true,
      enum: ["Fiction", "Non-Fiction", "Science", "History", "Biography", "Children", "Other"],
      default: "Other",
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      min: 0,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    publishedDate: {
      type: Date,
    },
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
);

const Book = mongoose.model("Book", bookSchema);

// -------------------------------------------------------------------
// 3. ROUTES
// -------------------------------------------------------------------

// CREATE - POST /books
app.post("/books", async (req, res) => {
  try {
    const book = new Book(req.body);
    const savedBook = await book.save();
    res.status(201).json(savedBook);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// READ ALL - GET /books
app.get("/books", async (req, res) => {
  try {
    const books = await Book.find();
    res.status(200).json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// READ ONE - GET /books/:id
app.get("/books/:id", async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }
    res.status(200).json(book);
  } catch (err) {
    res.status(400).json({ error: "Invalid ID or " + err.message });
  }
});

// UPDATE - PATCH /books/:id
app.patch("/books/:id", async (req, res) => {
  try {
    const updatedBook = await Book.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!updatedBook) {
      return res.status(404).json({ error: "Book not found" });
    }
    res.status(200).json(updatedBook);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE - DELETE /books/:id
app.delete("/books/:id", async (req, res) => {
  try {
    const deletedBook = await Book.findByIdAndDelete(req.params.id);
    if (!deletedBook) {
      return res.status(404).json({ error: "Book not found" });
    }
    res.status(200).json({ message: "Book deleted successfully", deletedBook });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// -------------------------------------------------------------------
// 4. START SERVER
// -------------------------------------------------------------------
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
