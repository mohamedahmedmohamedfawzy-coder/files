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
const multer = require("multer");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

const app = express();

// Middleware - REQUIRED to parse JSON bodies from Postman/clients
app.use(express.json());

// Serve uploaded files statically
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Ensure uploads folder exists
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

// File validation (images only)
const fileFilter = (req, file, cb) => {
  const allowedExtensions = /jpeg|jpg|png|webp|gif/;
  const mimetype = allowedExtensions.test(file.mimetype);
  const extname = allowedExtensions.test(path.extname(file.originalname).toLowerCase());

  if (mimetype && extname) {
    return cb(null, true);
  }
  cb(new Error("Only images (jpg, jpeg, png, webp, gif) are allowed"), false);
};

// Multer instance
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: fileFilter,
});

// Safe wrapper middleware to handle Multer errors
const handleUpload = (req, res, next) => {
  upload.single("coverImage")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    next();
  });
};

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
    coverImage: {
      type: String,
      default: "",
    },
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
);

const Book = mongoose.model("Book", bookSchema);

// -------------------------------------------------------------------
// 3. ROUTES
// -------------------------------------------------------------------

// Helper function to recursively convert string representations of numbers to actual numbers
// specifically for comparison operators ($gt, $gte, $lt, $lte) and numeric schema fields.
const convertNumericValues = (obj) => {
  for (const key in obj) {
    if (typeof obj[key] === "object" && obj[key] !== null) {
      convertNumericValues(obj[key]);
    } else if (typeof obj[key] === "string") {
      if (["$gt", "$gte", "$lt", "$lte"].includes(key) || ["price", "stock"].includes(key)) {
        if (!isNaN(obj[key]) && obj[key].trim() !== "") {
          obj[key] = Number(obj[key]);
        }
      }
    }
  }
};

// CREATE - POST /books (with Multer file upload)
app.post("/books", handleUpload, async (req, res) => {
  try {
    const bookData = { ...req.body };
    
    // If a file was uploaded, store its server-relative URL path
    if (req.file) {
      bookData.coverImage = `/uploads/${req.file.filename}`;
    }

    const book = new Book(bookData);
    const savedBook = await book.save();
    res.status(201).json(savedBook);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// READ ALL - GET /books with filtering, pagination, sorting
app.get("/books", async (req, res) => {
  try {
    // 1. Copy query object and exclude special params
    const reqQuery = { ...req.query };
    const excludeFields = ["page", "limit", "sort"];
    excludeFields.forEach((param) => delete reqQuery[param]);

    // 2. Build filter logic (handling gt, gte, lt, lte)
    let queryStr = JSON.stringify(reqQuery);
    queryStr = queryStr.replace(/\b(gt|gte|lt|lte|in)\b/g, (match) => `$${match}`);
    let filter = JSON.parse(queryStr);

    // Convert numeric string values for comparison operators and fields
    convertNumericValues(filter);

    // Support case-insensitive partial searches for string fields
    if (filter.title && typeof filter.title === "string") {
      filter.title = { $regex: filter.title, $options: "i" };
    }
    if (filter.author && typeof filter.author === "string") {
      filter.author = { $regex: filter.author, $options: "i" };
    }

    // 3. Sorting
    let sortBy = "-createdAt"; // Default: newest first
    if (req.query.sort) {
      sortBy = req.query.sort.split(",").join(" ");
    }

    // 4. Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    // Get total count of items matching the filter
    const totalItems = await Book.countDocuments(filter);
    const totalPages = Math.ceil(totalItems / limit);

    const books = await Book.find(filter)
      .sort(sortBy)
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      success: true,
      currentPage: page,
      itemsPerPage: limit,
      totalItems,
      totalPages,
      books,
    });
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

// UPDATE - PATCH /books/:id (with Multer file upload support)
app.patch("/books/:id", handleUpload, async (req, res) => {
  try {
    const bookData = { ...req.body };
    
    // Check if book exists first
    const existingBook = await Book.findById(req.params.id);
    if (!existingBook) {
      // If a file was uploaded but book doesn't exist, clean up the file
      if (req.file) {
        fs.unlinkSync(path.join(uploadDir, req.file.filename));
      }
      return res.status(404).json({ error: "Book not found" });
    }

    // If a new file is uploaded, remove the old one from disk
    if (req.file) {
      bookData.coverImage = `/uploads/${req.file.filename}`;
      if (existingBook.coverImage) {
        const oldFilePath = path.join(__dirname, existingBook.coverImage);
        if (fs.existsSync(oldFilePath)) {
          try {
            fs.unlinkSync(oldFilePath);
          } catch (err) {
            console.error(`Failed to delete old image file: ${oldFilePath}`, err.message);
          }
        }
      }
    }

    const updatedBook = await Book.findByIdAndUpdate(
      req.params.id,
      { $set: bookData },
      { new: true, runValidators: true }
    );

    res.status(200).json(updatedBook);
  } catch (err) {
    // Clean up uploaded file if save/update failed
    if (req.file) {
      try {
        fs.unlinkSync(path.join(uploadDir, req.file.filename));
      } catch (e) {
        console.error("Failed to delete temp file:", e.message);
      }
    }
    res.status(400).json({ error: err.message });
  }
});

// DELETE - DELETE /books/:id (with associated file cleanup)
app.delete("/books/:id", async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }

    // Delete the file associated with the book if it exists
    if (book.coverImage) {
      const filePath = path.join(__dirname, book.coverImage);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (err) {
          console.error(`Failed to delete image file for deleted book: ${filePath}`, err.message);
        }
      }
    }

    await Book.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: "Book deleted successfully", deletedBook: book });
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
