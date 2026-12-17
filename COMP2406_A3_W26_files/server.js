const express = require("express");
const path = require("path");
const session = require("express-session");
const { MongoClient, ObjectId } = require("mongodb");
const fs = require("fs/promises");

const app = express();
const PORT = 3000;

const MONGO_URL = "mongodb://localhost:27017";
const DB_NAME = "mwp";

let db;

// view engine
app.set("view engine", "pug");
app.set("views", path.join(__dirname, "views"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: "replace-this-with-a-secret",
    resave: false,
    saveUninitialized: false
}));

// static files
app.use(express.static(path.join(__dirname, "public")));
app.use("/images", express.static(path.join(__dirname, "images")));
app.get("/styles.css", (req, res) => {
    res.sendFile(path.join(__dirname, "styles.css"));
});

// helpers 
function wantsHtml(req) {
    const accept = (req.get("Accept") || "").toLowerCase();
    const forceJson = String(req.query.format || "").toLowerCase() === "json";
    if (forceJson) return false;
    return accept.includes("text/html");
}

function normalizeName(name) {return String(name || "").trim().toLowerCase();}

function toClientService(service) {
    return {
        id: service.id || service._id,
        name: service.name,
        minimumOrder: service.minimumOrder ?? service.minOrder ?? 0,
        serviceFee: service.serviceFee ?? 0,
        genres: service.genres || {}
    };
}

//database 
async function getServices() {
    const fromDb = await db.collection("services").find({}).toArray();
    if (fromDb.length) return fromDb;

    const dir = path.join(__dirname, "streamingServices");
    const files = (await fs.readdir(dir)).filter(f => f.endsWith(".json"));

    const fromFiles = [];
    for (const file of files) {
        const raw = await fs.readFile(path.join(dir, file), "utf8");
        try {
            const parsed = JSON.parse(raw);
            fromFiles.push(parsed);} 
        catch (e) {console.error(`Invalid JSON in ${file}:`, e.message);}
    } return fromFiles;
}

async function getStreamingServicesFromFolder() {
    const services = await getServices();
    return services.map(toClientService);
}

// build the query object 
function buildServiceQuery(rawId) {
    if (ObjectId.isValid(rawId)) return { _id: new ObjectId(rawId) };
    const numeric = Number(rawId);
    if (Number.isFinite(numeric)) return { id: numeric };
    return { id: rawId };
}

async function getServiceById(id) {
    const fromDb = await db.collection("services").findOne(buildServiceQuery(id));
    if (fromDb) return fromDb;

    const services = await getServices();
    return services.find(s => String(s.id ?? s._id ?? "") === String(id)) || null;
}
//update service 
async function updateService(service) {
    const query = service._id
        ? { _id: service._id instanceof ObjectId ? service._id : new ObjectId(service._id) }
        : buildServiceQuery(service.id);

    const { _id, ...setDoc } = service;
    return await db.collection("services").updateOne(query, { $set: setDoc });
}
//delete service and associated orders
async function deleteServiceAndOrders(serviceId) {
    const service = await getServiceById(serviceId);
    if (!service) return false;

    await db.collection("services").deleteOne({_id: service._id instanceof ObjectId ? service._id : new ObjectId(serviceId)});

    await db.collection("orders").deleteMany({
        $or: [
            { serviceId: String(serviceId) },
            { serviceName: service.name }
        ]
    });
    return true;
}

async function getOrders() {return await db.collection("orders").find({}).toArray();}

async function addOrder(order) {return await db.collection("orders").insertOne(order);}

async function getUserById(id) {
    if (!ObjectId.isValid(id)) return null;
    return await db.collection("users").findOne({ _id: new ObjectId(id) });
}

async function updateUser(user) {
    if (!user || !user._id) return null;
    const query = { _id: user._id instanceof ObjectId ? user._id : new ObjectId(user._id) };
    const { _id, ...setDoc } = user;
    return await db.collection("users").updateOne(query, { $set: setDoc });
}

//calculate stats for services based on orders
function calculateStats(servicesList, ordersList = []) {
    const getMoviesForService = (order, service) => {
        if (!order || !order.movies) return [];
        if (!Array.isArray(order.movies) && typeof order.movies === "object") {
            if (Array.isArray(order.movies[service.name])) return order.movies[service.name];
            if (Array.isArray(order.movies[String(service.id)])) return order.movies[String(service.id)];
            return [];
        }
        if (Array.isArray(order.movies)) {
            if ((order.serviceName && order.serviceName === service.name) ||(String(order.serviceId || "") === String(service.id))) 
            {return order.movies;}
            return order.movies.filter(m => m.serviceName === service.name || String(m.serviceId) === String(service.id));
        }
        return [];
    };

    // calculate stats for each service
    return servicesList.map(service => {
        let totalMovies = 0;
        let totalRevenue = 0;
        let ordersWithThisService = 0;
        const movieFrequency = {};

        for (const order of ordersList) {
            const movies = getMoviesForService(order, service);
            if (!movies.length) continue;

            ordersWithThisService += 1;
            totalMovies += movies.length;

            // calculate revenue from movies
            const movieSubtotal = movies.reduce((sum, m) => sum + (Number(m.price) || 0), 0);
            const feeByName = order.fees?.[service.name];
            const feeById = order.fees?.[String(service.id)];
            const fee = Number(feeByName ?? feeById ?? order.serviceFee ?? service.serviceFee ?? 0) || 0;

            totalRevenue += movieSubtotal + fee;

            //track movie frequency
            for (const m of movies) {
                const title = m.title || "Unknown";
                movieFrequency[title] = (movieFrequency[title] || 0) + 1;
            }
        }

        //most frequently ordered movie
        let mostFrequentMovie = "N/A";
        let maxCount = 0;
        for (const [title, count] of Object.entries(movieFrequency)) {
            if (count > maxCount) {
                maxCount = count;
                mostFrequentMovie = title;
            }
        }

        const avgOrder = ordersWithThisService > 0 ? totalRevenue / ordersWithThisService : 0;

        return {service: service.name,totalMovies,totalRevenue,avgOrder,mostFrequentMovie};
    });
}

async function getStats() {
    const [services, orders] = await Promise.all([getServices(), getOrders()]);
    return calculateStats(services, orders);
}

//remove a movie from all orders when it's deleted from a service
async function removeMovieFromOrders(service, movieId) {
    const orders = await getOrders();
    const svcName = service.name;
    const svcId = String(service.id);
    let changed = false;

    for (const order of orders) {
        let updated = false;
        // handle movie removal 
        if (order.movies && !Array.isArray(order.movies)) {
            if (Array.isArray(order.movies[svcName])) {
                const before = order.movies[svcName].length;
                order.movies[svcName] = order.movies[svcName].filter(m => String(m.id) !== String(movieId));
                if (order.movies[svcName].length !== before) updated = true;
            }
            if (Array.isArray(order.movies[svcId])) {
                const before = order.movies[svcId].length;
                order.movies[svcId] = order.movies[svcId].filter(m => String(m.id) !== String(movieId));
                if (order.movies[svcId].length !== before) updated = true;
            }
        } else if (Array.isArray(order.movies)) {
            const before = order.movies.length;
            order.movies = order.movies.filter(
                m => !(String(m.id) === String(movieId) &&(m.serviceName === svcName || String(m.serviceId) === svcId)));
            if (order.movies.length !== before) updated = true;}
        if (updated) {
            changed = true;
            await db.collection("orders").replaceOne({ _id: order._id }, order);}
    }

    return changed;
}

// ============ MIDDLEWARE ============
app.use(async (req, res, next) => {
    try {
        const services = await getServices();
        res.locals.servicesNav = services.map(s => ({
            id: s.id ?? (s._id ? s._id.toString() : ""),
            name: s.name
        }));
        res.locals.currentUser = req.session.user || null;
        next();
    } catch (err) {next(err);}
});

//require authentication for protected routes
function requireAuth(req, res, next) {
    if (!req.session || !req.session.user) {
        if (wantsHtml(req)) return res.redirect("/login");
        return res.status(401).json({ message: "Authentication required" });
    } next();
}

function requireAdmin(req, res, next) {
    if (!req.session?.user) return res.redirect("/login");
    if (!req.session.user.admin) return res.status(403).send("Admin access required");
    next();
}
function requireSelfOrAdmin(req, res, next) {
    if (!req.session?.user) {
        if (wantsHtml(req)) return res.redirect("/login");
        return res.status(401).json({ message: "Authentication required" });
    }

    const isSelf = String(req.session.user.userId) === String(req.params.uID);
    if (req.session.user.admin || isSelf) return next();

    return res.status(403).send("Access denied");
}

// ============ ROUTES: AUTH ============
app.get("/login", (req, res) => {res.render("login", { currentPage: "login", error: null });});

app.get("/register", (req, res) => {res.render("register", { currentPage: "register", error: null });});

app.post("/login", async (req, res, next) => {
    try {
        const username = (req.body.username || "").trim();
        const password = (req.body.password || "").trim();

        if (!username || !password) {
            if (wantsHtml(req)) {
                return res.status(400).render("login", {
                    currentPage: "login",
                    error: "Username and password are required"
                });
            } return res.status(400).json({ message: "Username and password are required" });
        }

        const user = await db.collection("users").findOne({ username, password });
        if (!user) {
            if (wantsHtml(req)) {
                return res.status(401).render("login", {
                    currentPage: "login",
                    error: "Invalid username or password"
                });
            } return res.status(401).json({ message: "Invalid username or password" });
        }

        req.session.user = {
            userId: user._id.toString(),
            username: user.username,
            admin: !!user.admin
        };

        if (wantsHtml(req)) return res.redirect("/");
        return res.json({ message: "Login successful" });
    } catch (err) {next(err);}
});

app.post("/register", async (req, res, next) => {
    try {
        const username = (req.body.username || "").trim();
        const password = (req.body.password || "").trim();
        const privacy = req.body.privacy === "on";

        if (!username || !password) {
            if (wantsHtml(req)) {
                return res.status(400).render("register", {
                    currentPage: "register",
                    error: "Username and password are required"
                });
            }
            return res.status(400).json({ message: "Username and password are required" });
        }

        const existing = await db.collection("users").findOne({ username });
        if (existing) {
            if (wantsHtml(req)) {
                return res.status(409).render("register", {
                    currentPage: "register",
                    error: "Username already exists"
                });
            }
            return res.status(409).json({ message: "Username already exists" });
        }

        await db.collection("users").insertOne({
            username,
            password,
            privacy,
            admin: false
        });

        if (wantsHtml(req)) return res.redirect("/login");
        return res.status(201).json({ message: "Registration successful" });
    } catch (err) {
        next(err);
    }
});

app.get("/logout", (req, res) => {req.session.destroy(() => res.redirect("/"));});

// ============ ROUTES: PUBLIC ============


app.get("/", (req, res) => {res.render("home", { currentPage: "home" });});

// ============ ROUTES: PROTECTED (AUTH) ============
app.get("/orderForm", requireAuth, async (req, res, next) => {
    try {
        const services = await getServices();
        const submitted = String(req.query.submitted || "") === "1";

        res.render("orderForm", {
            currentPage: "orderForm",
            services,
            submitted
        });
    } catch (err) {next(err);}
});
//handle order submission
app.post("/submit-order", requireAuth, async (req, res, next) => {
    try {
        const serviceId = String(req.body.serviceId || "");
        const serviceName = String(req.body.serviceName || "").trim();
        const incomingMovies = Array.isArray(req.body.movies) ? req.body.movies : [];

        if (!serviceId || !serviceName || incomingMovies.length === 0) {return res.status(400).json({ message: "Invalid order payload" });}
        const movies = incomingMovies.map(m => ({
            id: String(m.id || m.movieId || ""),
            title: String(m.title || "Untitled"),
            genre: String(m.genre || ""),
            price: Number(m.price) || 0,
            serviceId,
            serviceName
        }));

        // calculate totals
        const subtotal = movies.reduce((sum, m) => sum + m.price, 0);
        const tax = subtotal * 0.13;
        const serviceFee = Number(req.body.serviceFee) || 0;
        const total = subtotal + tax + serviceFee;

        const orderToSave = {
            user: req.session.user.userId,username: req.session.user.username,serviceId,
            serviceName,movies,subtotal,tax,serviceFee,total,
            fees: {[serviceName]: serviceFee,[serviceId]: serviceFee},
            timestamp: new Date()
        };

        await addOrder(orderToSave);

        if (wantsHtml(req)) return res.redirect("/orderForm?submitted=1");
        return res.status(201).json({ message: "Order placed successfully", reload: true });
    } catch (err) {next(err);}
});
//display stats 
app.get("/stats", requireAuth, async (req, res, next) => {
    try {
        const calculatedStats = await getStats();

        const folderServices = await getStreamingServicesFromFolder();
        const byName = new Map((calculatedStats || []).map(s => [normalizeName(s.service), s]));

        const stats = folderServices.map(svc => {
            const found = byName.get(normalizeName(svc.name));
            return found || {
                service: svc.name,
                totalMovies: 0,
                totalRevenue: 0,
                avgOrder: 0,
                mostFrequentMovie: "N/A"
            };
        });

        return res.render("stats", {
            currentPage: "stats",
            stats,
            folderServiceCount: folderServices.length
        });
    } catch (err) {next(err);}
});

app.get(
    ["/streamingservices", "/streamingServices", "/streamingservice", "/streamingService"],
    requireAuth,
    async (req, res, next) => {
        try {
            const services = await getServices();
            const normalized = services.map(toClientService);
            return res.json({ count: normalized.length, services: normalized });
        } catch (err) {next(err);}
    }
);

app.get(
    ["/streamingservices/:sID","/streamingServices/:sID","/streamingservice/:sID","/streamingService/:sID"], requireAuth,
    async (req, res, next) => {
        try {
            const service = await getServiceById(req.params.sID);
            if (!service) return res.status(404).json({ message: "Service not found" });
            return res.json(toClientService(service));
        } catch (err) {next(err);}
    }
);

// ============ ROUTES: ADMIN ============
app.get("/admin", requireAdmin, async (req, res, next) => {
    try {
        const services = await getServices();
        res.render("admin", {currentPage: "admin",services,user: req.session.user});
    } catch (err) {next(err);}
});

app.get("/services", requireAdmin, async (req, res, next) => {
    try {
        const services = await getServices();
        res.render("services", {currentPage: "services",services});
    } catch (err) {next(err);}
});

app.post("/services", requireAdmin, async (req, res, next) => {
    try {
        const name = String(req.body.name || "").trim();
        if (!name) return res.status(400).json({ message: "Service name required" });

        const existing = await db.collection("services").findOne({ name });
        if (existing) return res.status(409).json({ message: "Service already exists" });

        const result = await db.collection("services").insertOne({name,genres: {},serviceFee: 0,minimumOrder: 0});

        res.status(201).json({ message: "Service added", id: result.insertedId });
    } catch (err) {next(err);}
});

app.delete("/services", requireAdmin, async (req, res, next) => {
    try {
        const services = await getServices();
        for (const service of services) {await deleteServiceAndOrders(service._id || service.id);}
        res.json({ message: "All services removed" });
    } catch (err) {next(err);}
});

app.delete("/services/:sID", requireAdmin, async (req, res, next) => {
    try {
        const ok = await deleteServiceAndOrders(req.params.sID);
        if (!ok) return res.status(404).json({ message: "Service not found" });
        res.json({ message: "Service removed" });
    } catch (err) {next(err);}
});

app.get("/services/:sID", requireAdmin, async (req, res, next) => {
    try {
        const service = await getServiceById(req.params.sID);
        if (!service) {
            if (wantsHtml(req)) {
                return res.status(404).render("serviceInfo", {
                    currentPage: "admin",
                    service: null,
                    error: "Service not found"
                });
            } return res.status(404).json({ message: "Service not found" });
        }

        if (wantsHtml(req)) {
            return res.render("serviceInfo", {currentPage: "admin",service});
        } return res.json(service);
    } catch (err) {next(err);}
});

app.put("/services/:sID", requireAdmin, async (req, res, next) => {
    try {
        const service = await getServiceById(req.params.sID);
        if (!service) return res.status(404).json({ message: "Service not found" });

        const name = (req.body.name || "").trim();
        const serviceFee = Number(req.body.serviceFee);
        const minimumOrder = Number(req.body.minimumOrder);

        if (!name) return res.status(400).json({ message: "Service name is required" });
        if (!Number.isFinite(serviceFee) || serviceFee < 0) {return res.status(400).json({ message: "Invalid service fee" });}
        if (!Number.isFinite(minimumOrder) || minimumOrder < 0) {return res.status(400).json({ message: "Invalid minimum order" });}
        service.name = name;
        service.serviceFee = serviceFee;
        service.minimumOrder = minimumOrder;

        await updateService(service);
        res.json({
            message: "Service updated successfully",
            service: {id: service.id,name: service.name,serviceFee: service.serviceFee,minimumOrder: service.minimumOrder}
        });
    } catch (err) {next(err);}
});

app.post("/services/:sID/genres", requireAdmin, async (req, res, next) => {
    try {
        const service = await getServiceById(req.params.sID);
        if (!service) return res.status(404).json({ message: "Service not found" });
        const genre = (req.body.genre || "").trim();
        if (!genre) return res.status(400).json({ message: "Genre name is required" });
        if (!service.genres) service.genres = {};
        if (service.genres[genre]) {return res.status(409).json({ message: "Genre already exists" });}

        service.genres[genre] = [];
        await updateService(service);

        res.status(201).json({
            message: "Genre added successfully",
            genre
        });
    } catch (err) {next(err);}
});

app.post("/services/:sID/movies", requireAdmin, async (req, res, next) => {
    try {
        const service = await getServiceById(req.params.sID);
        if (!service) return res.status(404).json({ message: "Service not found" });

        const title = (req.body.title || "").trim();
        const description = (req.body.description || "").trim();
        const genre = (req.body.genre || "").trim();
        const year = Number(req.body.year);
        const price = Number(req.body.price);

        if (!title) return res.status(400).json({ message: "Movie title is required" });
        if (!description) return res.status(400).json({ message: "Movie description is required" });
        if (!genre || !service.genres || !service.genres[genre]) {
            return res.status(400).json({ message: "Invalid genre" });
        }
        if (!Number.isFinite(year) || year < 1900 || year > 2099) {
            return res.status(400).json({ message: "Invalid year" });
        }
        if (!Number.isFinite(price) || price < 0) {
            return res.status(400).json({ message: "Invalid price" });
        }

        // find the highest movie ID across all services
        const allServices = await getServices();
        let maxId = 0;
        for (const svc of allServices) {
            for (const movieList of Object.values(svc.genres || {})) {
                for (const movie of movieList) {
                    if (Number(movie.id) > maxId) maxId = Number(movie.id);
                }
            }
        }

        const newMovie = {id: maxId + 1,title,description,year,price};
        service.genres[genre].push(newMovie);
        await updateService(service);
        res.status(201).json({message: "Movie added successfully",movie: newMovie});
    } catch (err) {next(err);}
});

app.delete("/services/:sID/movies/:mID", requireAdmin, async (req, res, next) => {
    try {
        const service = await getServiceById(req.params.sID);
        if (!service) return res.status(404).json({ message: "Service not found" });

        if (!service.genres || typeof service.genres !== "object") {
            return res.status(404).json({ message: "Movie not found" });
        }

        const requestedGenre = (req.body.genre || "").trim();
        const genreNames = requestedGenre ? [requestedGenre] : Object.keys(service.genres);

        let foundGenre = null;
        let movieIndex = -1;

        // search for the movie across genres
        for (const g of genreNames) {
            const arr = service.genres[g];
            if (!Array.isArray(arr)) continue;
            const idx = arr.findIndex(m => String(m.id) === String(req.params.mID));
            if (idx !== -1) {
                foundGenre = g;
                movieIndex = idx;
                break;
            }
        }
        if (!foundGenre || movieIndex === -1) {return res.status(404).json({ message: "Movie not found" });}
        const removedMovie = service.genres[foundGenre].splice(movieIndex, 1)[0];
        await updateService(service);
        await removeMovieFromOrders(service, req.params.mID);
        res.json({message: "Movie removed successfully",removed: removedMovie});
    } catch (err) {next(err);}
});

app.get("/users", requireAdmin, async (req, res, next) => {
    try {
        const users = await db.collection("users")
            .find({}, { projection: { password: 0 } })
            .sort({ admin: -1, username: 1 })
            .toArray();

        res.render("users", {
            currentPage: "users",users,userCount: users.length});
    } catch (err) {next(err);}
});

app.get("/users/:uID", requireSelfOrAdmin, async (req, res, next) => {
    try {
        const user = await getUserById(req.params.uID);

        if (!user) {
            if (wantsHtml(req)) {
                return res.status(404).render("userInfo", {currentPage: "admin",user: null,error: "User not found"});
            }
            return res.status(404).json({ message: "User not found" });
        }
        if (wantsHtml(req)) {return res.render("userInfo", {currentPage: "admin",user});}
        return res.json(user);
    } catch (err) {next(err);}
});

app.put("/users/:uID", requireSelfOrAdmin, async (req, res, next) => {
    try {
        const user = await getUserById(req.params.uID);

        if (!user) {
            if (wantsHtml(req)) {
                return res.status(404).render("userInfo", {
                    currentPage: "admin",
                    user: null,
                    error: "User not found"
                });
            }return res.status(404).json({ message: "User not found" });
        }

        user.username = (req.body.username || "").trim();
        if (req.body.password) user.password = (req.body.password || "").trim();
        user.privacy = req.body.privacy === "on";
        await updateUser(user);
        res.json({
            message: "User updated successfully",
            user: {id: user._id.toString(),username: user.username,privacy: user.privacy,admin: user.admin}
        });
    } catch (err) {next(err);}
});

app.delete("/users/:uID", requireAdmin, async (req, res, next) => {
    try {
        if (!ObjectId.isValid(req.params.uID)) {return res.status(400).json({ message: "Invalid user id" });}
        const result = await db.collection("users").deleteOne({ _id: new ObjectId(req.params.uID) });
        if (result.deletedCount === 0) {return res.status(404).json({ message: "User not found" });}
        return res.json({ message: "User removed" });
    } catch (err) {next(err);}
});

// ============ ERROR HANDLER ============

//global error handler 
app.use((err, req, res, next) => {
    console.error(err);

    if (wantsHtml(req)) {return res.status(500).render("home", {currentPage: "home",error: "Internal server error"});}
    return res.status(500).json({ message: "Internal server error" });
});

// ============ START SERVER ============
async function startServer() {
    const client = new MongoClient(MONGO_URL);
    await client.connect();
    db = client.db(DB_NAME);

    app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
    });
}
startServer().catch(err => {
    console.error("Failed to start server:", err);
    process.exit(1);
});