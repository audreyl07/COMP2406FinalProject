(() => { //dom elements 
    const serviceSelect = document.getElementById("serviceSelect");
    const serviceNameEl = document.getElementById("serviceName");
    const minOrderEl = document.getElementById("minOrder");
    const serviceFeeEl = document.getElementById("serviceFee");
    const genreListEl = document.getElementById("genreList");
    const moviesContainerEl = document.getElementById("moviesContainer");

    if (!serviceSelect || !genreListEl || !moviesContainerEl) return;

    const IMAGE_BASE = "/images";
    let servicesCache = [];
    let currentService = null;
    let currentOrder = new Map();

    function escapeHtml(value) {
        return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function normalizeService(service) {
        return {
            id: String(service.id ?? service._id ?? ""),
            name: service.name || "Unnamed Service",
            serviceFee: Number(service.serviceFee) || 0,
            minimumOrder: Number(service.minimumOrder) || 0,
            genres: (service.genres && typeof service.genres === "object") ? service.genres : {}
        };
    }

    function getToggleIconCandidates(isSelected) {
        // unselected by default, selected after click
        if (isSelected) {return [`${IMAGE_BASE}/selected.svg`,`${IMAGE_BASE}/select.svg`];}
        return [`${IMAGE_BASE}/unselected.svg`,`${IMAGE_BASE}/unselect.svg`];
    }

    function resolveMovieImage(service, movie) {
        const candidates = [movie.svg, movie.image, movie.imageUrl, movie.poster, movie.posterUrl].filter(Boolean);
        const serviceId = String(service?.id || "");
        const movieId = String(movie?.id || "");
        if (serviceId && movieId) candidates.push(`${IMAGE_BASE}/${serviceId}/${movieId}.svg`);
        if (movieId) candidates.push(`${IMAGE_BASE}/${movieId}.svg`);
        return candidates[0] || "";
    }

    //movie ids 
    function movieKey(movie) {return `${movie._genre || ""}::${String(movie.id ?? "")}`;}
    function allMoviesForGenre(service, genre) {
        if (genre === "__ALL__") {return Object.entries(service.genres || {}).flatMap(([g, arr]) => (Array.isArray(arr) ? arr : []).map(m => ({ ...m, _genre: g })));}
        const list = service.genres?.[genre];
        return Array.isArray(list) ? list.map(m => ({ ...m, _genre: genre })) : [];
    }

    function populateServiceSelect(services) {
        serviceSelect.innerHTML = "";
        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = `-- Select a Service (${services.length}) --`;
        serviceSelect.appendChild(placeholder);

        for (const service of services) {
            const option = document.createElement("option");
            option.value = service.id;
            option.textContent = service.name;
            option.dataset.fee = String(service.serviceFee);
            option.dataset.min = String(service.minimumOrder);
            serviceSelect.appendChild(option);
        }
    }
    //rendering functions
    function renderServiceInfo(service) {
        serviceNameEl.textContent = service ? service.name : "";
        minOrderEl.textContent = service ? `Minimum Order: $${service.minimumOrder.toFixed(2)}` : "";
        serviceFeeEl.textContent = service ? `Service Fee: $${service.serviceFee.toFixed(2)}` : "";
    }

    function getOrderItemImage(item) {
        if (item.image) return item.image;

        // fallback guesses if image was not stored in currentOrder
        const movieId = String(item.movieId || "");
        if (movieId) {return `${IMAGE_BASE}/${movieId}.svg`;}
        return "";
    }

    function renderOrderPanel() {
        const orderListEl = document.getElementById("orderList");
        const totalFeesEl = document.getElementById("total-fees");
        const subtotalEl = document.getElementById("subtotal");
        const taxEl = document.getElementById("tax");
        const totalEl = document.getElementById("total");
        const minOrderMsgEl = document.getElementById("minOrderMsg");
        const submitBtn = document.getElementById("submitOrder");

        if (!orderListEl || !totalFeesEl || !subtotalEl || !taxEl || !totalEl || !minOrderMsgEl || !submitBtn) return;

        orderListEl.innerHTML = "";
        //subtotal 
        let subtotal = 0;
        for (const [key, item] of currentOrder.entries()) {
            subtotal += Number(item.price) || 0;

            const toggleCandidates = getToggleIconCandidates(true);
            const toggleIcon = toggleCandidates[0];
            const orderImgSrc = getOrderItemImage(item);

            const li = document.createElement("li");
            li.className = "movie-card order-movie-card";
            li.innerHTML = `
                ${orderImgSrc ? `<img class="movie-thumb order-movie-thumb" src="${escapeHtml(orderImgSrc)}" alt="${escapeHtml(item.title || "Movie cover")}" onerror="this.style.display='none'">` : ""}
                <div class="movie-title-row">
                    <img class="select-toggle-img order-toggle-img"
                         src="${escapeHtml(toggleIcon)}"
                         data-fallback="${escapeHtml(toggleCandidates[1] || "")}"
                         alt="Unselect"
                         title="Unselect"
                         role="button"
                         tabindex="0"
                         data-key="${escapeHtml(key)}">
                    <h4>${escapeHtml(item.title)}</h4>
                </div>
                <p class="movie-price"><strong>Price:</strong> $${(Number(item.price) || 0).toFixed(2)}</p>
            `;
            orderListEl.appendChild(li);

            const toggleImg = li.querySelector(".order-toggle-img");
            if (toggleImg) {
                toggleImg.addEventListener("error", function onImgErr() {
                    const fb = this.getAttribute("data-fallback");
                    if (fb && this.src !== new URL(fb, window.location.origin).href) {this.src = fb;} 
                    else {this.style.display = "none";}
                }, { once: true });
            }

            const removeFromOrder = () => {
                currentOrder.delete(key);
                renderOrderPanel();
                const activeText = document.querySelector(".genre-btn.active")?.textContent;
                const activeGenre = activeText === "All" ? "__ALL__" : activeText;
                if (currentService && activeGenre) renderMovies(currentService, activeGenre);
            };

            toggleImg?.addEventListener("click", removeFromOrder);
            toggleImg?.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    removeFromOrder();
                }
            });
        }
        //calculate totals and fees
        const serviceFee = Number(currentService?.serviceFee) || 0;
        const tax = subtotal * 0.13;
        const total = subtotal + tax + serviceFee;
        const minimum = Number(currentService?.minimumOrder) || 0;

        totalFeesEl.textContent = `Service Fee: $${serviceFee.toFixed(2)}`;
        subtotalEl.textContent = `Subtotal: $${subtotal.toFixed(2)}`;
        taxEl.textContent = `Tax (13%): $${tax.toFixed(2)}`;
        totalEl.textContent = `Total: $${total.toFixed(2)}`;

        const meetsMin = subtotal >= minimum;
        minOrderMsgEl.textContent = meetsMin ? "" : `Minimum order not met. Add $${Math.max(0, minimum - subtotal).toFixed(2)} more.`;
        submitBtn.classList.toggle("hidden", !meetsMin || currentOrder.size === 0);
    }
    //render movies for genre and service
    function renderMovies(service, genre) {
        moviesContainerEl.innerHTML = "";
        if (!service || !genre) return;

        const movies = allMoviesForGenre(service, genre);
        if (!movies.length) {
            moviesContainerEl.innerHTML = "<p>No movies in this genre.</p>";
            return;
        }

        for (const movie of movies) {
            const key = movieKey(movie);
            const isSelected = currentOrder.has(key);

            const toggleCandidates = getToggleIconCandidates(isSelected);
            const toggleIcon = toggleCandidates[0];

            const imgSrc = resolveMovieImage(service, movie);
            const safeTitle = escapeHtml(movie.title || "Untitled");
            const safeYear = escapeHtml(movie.year ?? "N/A");
            const safePrice = (Number(movie.price) || 0).toFixed(2);
            const safeDesc = escapeHtml(movie.description || "");
            const safeGenre = escapeHtml(movie._genre || genre || "N/A");

            const card = document.createElement("article");
            card.className = `movie-card${isSelected ? " selected" : ""}`;
            card.innerHTML = `
                ${imgSrc ? `<img class="movie-thumb" src="${escapeHtml(imgSrc)}" alt="${safeTitle} cover" onerror="this.style.display='none'">` : ""}
                <div class="movie-title-row">
                    <img class="select-toggle-img"
                         src="${escapeHtml(toggleIcon)}"
                         data-fallback="${escapeHtml(toggleCandidates[1] || "")}"
                         alt="${isSelected ? "Unselect" : "Select"}"
                         title="${isSelected ? "Unselect" : "Select"}"
                         role="button"
                         tabindex="0"
                         data-key="${escapeHtml(key)}">
                    <h4>${safeTitle} (${safeYear}) - $${safePrice}</h4>
                </div>
                <p>${safeDesc} <strong>Genre:</strong> ${safeGenre}</p>
            `;
            moviesContainerEl.appendChild(card);

            const toggleImg = card.querySelector(".select-toggle-img");
            if (toggleImg) {
                toggleImg.addEventListener("error", function onImgErr() {
                    const fb = this.getAttribute("data-fallback");
                    if (fb && this.src !== new URL(fb, window.location.origin).href) {
                        this.src = fb;
                    } else {
                        this.style.display = "none";
                    }
                }, { once: true });
            }

            const toggleSelection = () => {
                if (currentOrder.has(key)) currentOrder.delete(key);
                else currentOrder.set(key, {
                    movieId: String(movie.id ?? ""),
                    title: movie.title || "Untitled",
                    price: Number(movie.price) || 0,
                    genre: movie._genre || "",
                    image: imgSrc || ""
                });

                renderMovies(service, genre);
                renderOrderPanel();
            };
            toggleImg?.addEventListener("click", toggleSelection);
            toggleImg?.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSelection();
                }
            });
        }
    }
    //render genres 
    function renderGenres(service) {
        genreListEl.innerHTML = "";
        if (!service) return;

        const serviceGenres = Object.keys(service.genres || {});
        if (!serviceGenres.length) {
            moviesContainerEl.innerHTML = "<p>No genres available for this service.</p>";
            return;
        }

        const genres = ["__ALL__", ...serviceGenres];
        let activeGenre = "__ALL__";

        genres.forEach((genre, index) => {
            const li = document.createElement("li");
            li.className = "genre-item";

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "genre-btn";
            btn.textContent = genre === "__ALL__" ? "All" : genre;
            if (index === 0) btn.classList.add("active");

            btn.addEventListener("click", () => {
                activeGenre = genre;
                genreListEl.querySelectorAll(".genre-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                renderMovies(service, activeGenre);
            });
            li.appendChild(btn);
            genreListEl.appendChild(li);
        });
        renderMovies(service, activeGenre);
    }
    //get service details 
    async function fetchServiceDetails(serviceId) {
        const res = await fetch(`/streamingservices/${encodeURIComponent(serviceId)}?t=${Date.now()}`, {
            credentials: "include",
            cache: "no-store"
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return normalizeService(await res.json());
    }

    async function handleServiceChange() {
        const selectedId = String(serviceSelect.value || "");
        if (!selectedId) {
            currentService = null;
            currentOrder.clear();
            renderServiceInfo(null);
            genreListEl.innerHTML = "";
            moviesContainerEl.innerHTML = "";
            renderOrderPanel();
            return;
        }

        let service = servicesCache.find(s => String(s.id) === selectedId);
        if (!service) return;

        try {
            service = await fetchServiceDetails(selectedId);
            const idx = servicesCache.findIndex(s => String(s.id) === selectedId);
            if (idx !== -1) servicesCache[idx] = service;
        } catch {}

        currentService = service;
        currentOrder.clear();
        renderServiceInfo(service);
        renderGenres(service);
        renderOrderPanel();
    }

    //submit order 
    async function submitCurrentOrder() {
        if (!currentService || currentOrder.size === 0) return;

        const submitBtn = document.getElementById("submitOrder");
        if (submitBtn) submitBtn.disabled = true;

        const movies = Array.from(currentOrder.values()).map(item => ({
            id: item.movieId,
            title: item.title,
            genre: item.genre,
            price: Number(item.price) || 0
        }));

        const subtotal = movies.reduce((sum, m) => sum + m.price, 0);
        const tax = subtotal * 0.13;
        const serviceFee = Number(currentService.serviceFee) || 0;
        const total = subtotal + tax + serviceFee;

        try {
            const res = await fetch("/submit-order", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    serviceId: currentService.id,
                    serviceName: currentService.name,
                    movies,
                    subtotal,
                    tax,
                    serviceFee,
                    total
                })
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            alert("Order placed successfully.");
            window.location.href = "/orderForm?submitted=1";
        } catch (err) {
            alert("Failed to place order.");
            if (submitBtn) submitBtn.disabled = false;
        }
    }
    //load services on page load
    async function loadServices() {
        const fallback = Array.isArray(window.servicesData) ? window.servicesData.map(normalizeService) : [];

        try {
            const res = await fetch(`/streamingservices?t=${Date.now()}`, {
                credentials: "include",
                cache: "no-store"
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const payload = await res.json();
            const list = Array.isArray(payload.services) ? payload.services : [];
            servicesCache = list.map(normalizeService);
        } catch (err) {
            console.error("Failed to load /streamingservices:", err);
            servicesCache = fallback;
        }
        populateServiceSelect(servicesCache);
        if (servicesCache.length > 0) {
            serviceSelect.value = String(servicesCache[0].id);
            await handleServiceChange();
        } else {handleServiceChange();}
    }
    serviceSelect.addEventListener("change", () => { handleServiceChange(); });
    const submitBtn = document.getElementById("submitOrder");
    submitBtn?.addEventListener("click", submitCurrentOrder);
    loadServices();
})();