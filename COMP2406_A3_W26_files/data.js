let streamingServices = [];

// on page load, request services
window.addEventListener('DOMContentLoaded', () => {
    fetch('/services')
        .then(response => {
            //error check 
            if (!response.ok) { throw new Error(`HTTP error! status: ${response.status}`);}
            return response.json();
        })
        .then(data => {
            streamingServices = data; // store summary data
            window.dispatchEvent(new Event('servicesLoaded'));
        })
        .catch(err => { console.error('Error loading streaming services:', err);}); //log errors 
});