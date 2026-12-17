# COMP 2406 - Assignment 4
- Name: Audrey Lai
- Student Number: 101339232

Full-stack movie-rental web application built with **Express.js**, **Pug templating**, and **MongoDB**. Users can register, log in, browse streaming services, place orders, and view detailed statistics. Admins can manage services, genres, movies, and users.

---

## What the App Does

- **User Authentication:**
  - User registration with password storage.
  - Secure login/logout with session management.
  - Privacy settings (public/private profile).
  - Admin role assignment for administrative tasks.

- **Streaming Service Management:**
  - Load services from MongoDB or fallback to JSON files in `streamingServices/`.
  - Admin panel to add/remove services dynamically.
  - Edit service metadata (name, service fee, minimum order).
  - Add, edit, and remove genres per service.
  - Add, view, and delete movies with full metadata (title, description, year, price).

- **Order Form:**
  - Authenticated users only.
  - Browse and filter movies by genre.
  - Add/remove movies with visual selection feedback.
  - Per-service minimum-order enforcement with warnings.
  - Real-time totals: subtotal, service fees, tax (13%), and grand total.
  - Submit orders to database.

- **Statistics Dashboard:**
  - Authenticated users only.
  - Per-service analytics:
    - Total movies ordered.
    - Total revenue (movies + service fees, excluding tax).
    - Average order cost per service.
    - Most frequently ordered movie title.

- **User Management:**
  - Admin can view all registered users.
  - Users can view and edit their own profiles.
  - Admins can edit any user's information or delete accounts.

- **Dynamic Navigation:**
  - Auto-populated service links in header.
  - Active page highlighting.
  - User login status indicator.

---

## Project Structure

```
COMP2406_A4_W26_files/
├── COMP2406_A3_W26_files/
│   ├── server.js                 # Express server with all routes
│   ├── styles.css                # Shared styling across all pages
│   ├── initializeDatabase.js     # Populate MongoDB with initial data
│   ├── streamingServices/        # Directory of service JSON files
│   │   ├── cinemaTime.json
│   │   ├── movieVerse.json
│   │   ├── streamIt.json
│   │   └── ...
│   ├── images/                   # Static images and icons
│   │   ├── movielogo.svg
│   │   ├── moviebanner.svg
│   │   ├── selected.svg
│   │   ├── unselected.svg
│   │   └── remove.svg
│   ├── public/                   # Client-side JavaScript files
│   │   ├── interact.js           # Order form logic
│   │   ├── admin.js              # Service management (add/remove)
│   │   └── data.js               # Service data loader (fallback)
│   └── views/                    # Pug template files
│       ├── home.pug              # Home page
│       ├── login.pug             # Login page
│       ├── register.pug          # Registration page
│       ├── orderForm.pug         # Order form page
│       ├── stats.pug             # Statistics dashboard
│       ├── services.pug          # Admin service management
│       ├── serviceInfo.pug       # Individual service editor
│       ├── users.pug             # Admin user list
│       ├── userInfo.pug          # Individual user editor
│       ├── admin.pug             # Admin panel home
│       ├── layout.pug            # Master template
│       └── partials/
│           └── header.pug        # Shared header with navigation
├── initializeDatabase.js         # Initialize MongoDB with seed data
├── package.json                  # Node.js dependencies
└── README.md                     # This file
```
---
## Key Features

### Authentication & Authorization
- User registration with unique usernames.
- Secure login with session management.
- Password storage (plaintext for assignment; production should use bcrypt).
- Admin-only routes and operations.
- Self-service user profile updates.

### Dynamic Admin Interface
- Add/remove streaming services on the fly.
- Edit service name, service fee, and minimum order requirement.
- Manage genres per service.
- Add, view, and delete movies with full metadata.
- View all registered users.
- Edit or delete user accounts.

### Smart Order Form
- Real-time genre filtering.
- Visual feedback (selected/unselected icons) for movie choices.
- Automatic minimum-order validation per service.
- Service fee applied once per service (not per movie).
- 13% tax calculated on subtotal.
- Submit button disabled until minimum order is met.
- Orders saved to MongoDB with user and timestamp.

### User Management
- Admin can list all users with privacy and role information.
- Users can view and update their own profiles.
- Users can change password, username, and privacy setting.
- Admins can manage any user account.

### Statistics & Analytics
- Reads all orders from MongoDB.
- Calculates per-service metrics:
  - Total movies ordered.
  - Total revenue (movies + service fees).
  - Average order cost.
  - Most frequently ordered movie.
- Persists across server restarts (stored in MongoDB).

---

## File Descriptions

### Server-side
- **server.js**
  - Express app with Pug templating and session middleware.
  - MongoDB connection and database operations.
  - Routes for authentication, pages, and API endpoints.
  - Service, genre, movie, order, and user CRUD operations.
  - Statistics calculation and aggregation.
  - Middleware for authentication and authorization.
  - Global error handler.

- **initializeDatabase.js**
  - Connects to MongoDB.
  - Loads streamin services from JSON files.
  - Populates `services` collection.
  - Creates 10 default users (9 regular, 1 admin).
  - Resets `orders` collection to empty.
  - Preserves existing `users` collection on re-run.

### Client-side (public/)
- **interact.js**
  - Populates service dropdown
  - Fetches full service details on selection.
  - Renders genres and movies dynamically.
  - Manages order state (add/remove movies).
  - Calculates totals and enforces minimum-order rules.
  - Submits orders to `/submit-order`.
  - Fully commented with section headers and function documentation.

- **admin.js**
  - Add new services via form.
  - Delete individual services with confirmation.
  - Delete all services at once.
  - Form validation and error display.
  - Fully commented with section headers and function documentation.

- **data.js**
  - Fallback data loader if frontend services don't load from API.

---

## Running the App

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Initialize MongoDB**
   ```bash
   cd "e:\Uni\COMP 2406\COMP2406_A4_W26_files"
   node initializeDatabase.js
   ```

3. **Start the Server**
   ```bash
   cd COMP2406_A3_W26_files
   node server.js
   ```

4. **Open in Browser**
   - Home: `http://localhost:3000/`
   - Register: `http://localhost:3000/register`
   - Login: `http://localhost:3000/login`
   - Order Form: `http://localhost:3000/orderForm` (requires login)
   - Statistics: `http://localhost:3000/stats` (requires login)
   - Admin Services: `http://localhost:3000/services` (admin only)
   - Admin Users: `http://localhost:3000/users` (admin only)

---

## Default Test Users

After running `initializeDatabase.js`:

| Username | Password | Role |
|----------|----------|------|
| `user1`–`user9` | `password` | Regular User |
| `admin` | `password` | Admin |

---

## Important Notes

- **Service Files:** Each streaming service is stored as a separate JSON file in `streamingServices/`.
- **Order Storage:** Orders are stored in-memory (`orders` array). Restarting the server resets all orders and statistics.
- **Duplicate Prevention:** Template files like `streamingservice.json` are ignored when loading services.
- **Static Assets:** Images, styles, and client scripts are served from root-relative paths (`/images/...`, `/styles.css`, `/interact.js`).

---

## AI Disclosure Statement
I used an AI coding assistant (GitHub Copilot, Claude Haiku 4.5) to help with:
- Drafting comprehensive comments throughout codebase.
- Debugging file paths, route issues, and data normalization.
- Updating README and project documentation.

All core logic, database schema design, code changes, bug fixes, and testing were reviewed, understood, and verified by me.