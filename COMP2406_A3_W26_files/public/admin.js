//dom elements 
const serviceNameInput = document.getElementById("serviceName");
const addServiceForm = document.getElementById("addServiceForm");
const removeAllBtn = document.getElementById("removeAllBtn");
const statusMessage = document.getElementById("statusMessage");
const removeIcons = document.querySelectorAll(".remove-icon");

//utility functions 
function setStatus(message, isError = false) {
    if (!statusMessage) return;
    statusMessage.textContent = message;
    statusMessage.classList.toggle("error", isError);
    statusMessage.classList.toggle("success", !isError);
}

//event listeners
addServiceForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const serviceName = serviceNameInput?.value.trim();
    if (!serviceName) {
        setStatus("Service name must not be blank.", true);
        return;
    }
    try {
        const response = await fetch("/services", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ name: serviceName })
        });

        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Failed to add service");

        setStatus(`Successfully added: ${serviceName}`);
        if (serviceNameInput) serviceNameInput.value = "";
        window.location.reload();
    } catch (err) {
        setStatus(err.message, true);
    }
});

removeIcons.forEach(icon => {
    icon.addEventListener("click", async () => {
        const serviceId = icon.dataset.id;
        if (!confirm("Remove this service?")) return;
        try {
            const response = await fetch(`/services/${serviceId}`, {
                method: "DELETE",
                credentials: "include"
            });

            const result = await response.json();
            if (!response.ok) throw new Error(result.message || "Failed to remove service");

            window.location.reload();
        } catch (err) {
            setStatus(err.message, true);
        }
    });
});
//remove all services
removeAllBtn?.addEventListener("click", async () => {
    if (!confirm("Remove ALL services?")) return;

    try {
        const response = await fetch("/services", {
            method: "DELETE",
            credentials: "include"
        });

        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Failed to remove all services");

        window.location.reload();
    } catch (err) {
        setStatus(err.message, true);
    }
});