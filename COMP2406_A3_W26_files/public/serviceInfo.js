//DOM Elements - Service Details
const serviceNameInput = document.getElementById('serviceName');
const serviceFeeInput = document.getElementById('serviceFee');
const minimumOrderInput = document.getElementById('minimumOrder');
const saveChangesBtn = document.getElementById('saveChangesBtn');
const editStatusMessage = document.getElementById('editStatusMessage');

//DOM Elements - Genre Management
const genreSelect = document.getElementById('genreSelect');
const newGenreInput = document.getElementById('newGenreInput');
const addGenreBtn = document.getElementById('addGenreBtn');
const genreStatusMessage = document.getElementById('genreStatusMessage');

//DOM Elements - Movie Form
const movieTitleInput = document.getElementById('movieTitle');
const movieDescriptionInput = document.getElementById('movieDescription');
const movieYearInput = document.getElementById('movieYear');
const moviePriceInput = document.getElementById('moviePrice');
const addMovieBtn = document.getElementById('addMovieBtn');
const movieStatusMessage = document.getElementById('movieStatusMessage');

// remove icons
const removeIcons = document.querySelectorAll('.remove-icon');

// save changes 
saveChangesBtn.addEventListener('click', async () => {
    const updatedData = {
        name: serviceNameInput.value.trim(),
        serviceFee: parseFloat(serviceFeeInput.value),
        minimumOrder: parseFloat(minimumOrderInput.value)
    };

    // validate inputs
    if (!updatedData.name) {
        alert('Service name cannot be blank');
        return;
    }
    if (isNaN(updatedData.serviceFee) || updatedData.serviceFee < 0) {
        alert('Service fee must be a valid number');
        return;
    }
    if (isNaN(updatedData.minimumOrder) || updatedData.minimumOrder < 0) {
        alert('Minimum order must be a valid number');
        return;
    }

    try {//send update 
        const response = await fetch(`/services/${serviceId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        });

        const result = await response.json();

        if (response.ok) { //show success 
            alert('Service information updated successfully!');
            editStatusMessage.textContent = 'Changes saved successfully!';
            editStatusMessage.classList.add('success');
            editStatusMessage.classList.remove('error');
            setTimeout(() => window.location.reload(), 1500);
        } else { //show server error 
            alert(`Error: ${result.message || 'Failed to update service'}`);
            editStatusMessage.textContent = `Error: ${result.message}`;
            editStatusMessage.classList.add('error');
            editStatusMessage.classList.remove('success');
        }
    } catch (err) { //handle network/runtime errors 
        console.error('Error updating service:', err);
        alert('An error occurred while updating the service');
        editStatusMessage.textContent = 'Error updating service';
        editStatusMessage.classList.add('error');
        editStatusMessage.classList.remove('success');
    }
});

//add genre 
addGenreBtn.addEventListener('click', async () => {
    const newGenre = newGenreInput.value.trim();
    // validate input 
    if (!newGenre) {
        alert('Genre name cannot be blank');
        return;
    }

    //check if exists 
    const existingOptions = Array.from(genreSelect.options).map(opt => opt.value);
    if (existingOptions.includes(newGenre)) {
        alert(`Genre "${newGenre}" already exists`);
        return;
    }

    try {
        const response = await fetch(`/services/${serviceId}/genres`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ genre: newGenre })
        });

        const result = await response.json();

        if (response.ok) { //show success
            alert(`Genre "${newGenre}" added successfully!`);
            genreStatusMessage.textContent = `Genre "${newGenre}" added!`;
            genreStatusMessage.classList.add('success');
            genreStatusMessage.classList.remove('error');
            newGenreInput.value = '';
            setTimeout(() => window.location.reload(), 1000);
        } else {//show server error
            alert(`Error: ${result.message || 'Failed to add genre'}`);
            genreStatusMessage.textContent = `Error: ${result.message}`;
            genreStatusMessage.classList.add('error');
            genreStatusMessage.classList.remove('success');
        }
    } catch (err) {//handle errors 
        console.error('Error adding genre:', err);
        alert('An error occurred while adding the genre');
        genreStatusMessage.textContent = 'Error adding genre';
        genreStatusMessage.classList.add('error');
        genreStatusMessage.classList.remove('success');
    }
});

//add movie 
addMovieBtn.addEventListener('click', async () => {
    const title = movieTitleInput.value.trim();
    const description = movieDescriptionInput.value.trim();
    const year = parseInt(movieYearInput.value);
    const price = parseFloat(moviePriceInput.value);
    const genre = genreSelect.value;

    // Validate title
    if (!title) {
        alert('Movie title is required');
        return;
    }
    if (!description) {
        alert('Movie description is required');
        return;
    }
    if (isNaN(year) || year < 1900 || year > 2099) {
        alert('Please enter a valid year between 1900 and 2099');
        return;
    }
    if (isNaN(price) || price < 0) {
        alert('Please enter a valid price');
        return;
    }
    if (!genre) {
        alert('Please select a genre for the movie');
        return;
    }

    //build movie payload
    const movieData = {title,description,year,price,genre};

    try {//send add-movie request 
        const response = await fetch(`/services/${serviceId}/movies`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(movieData)
        });
        const result = await response.json();
        if (response.ok) {//success 
            alert(`Movie "${title}" added successfully!`);
            movieTitleInput.value = '';
            movieDescriptionInput.value = '';
            movieYearInput.value = '';
            moviePriceInput.value = '';
            movieStatusMessage.textContent = `Movie "${title}" added!`;
            movieStatusMessage.classList.add('success');
            movieStatusMessage.classList.remove('error');
            setTimeout(() => window.location.reload(), 1000);
        } else {//server error 
            alert(`Error: ${result.message || 'Failed to add movie'}`);
            movieStatusMessage.textContent = `Error: ${result.message}`;
            movieStatusMessage.classList.add('error');
            movieStatusMessage.classList.remove('success');
        }
    } catch (err) {//handle errors 
        console.error('Error adding movie:', err);
        alert('An error occurred while adding the movie');
        movieStatusMessage.textContent = 'Error adding movie';
        movieStatusMessage.classList.add('error');
        movieStatusMessage.classList.remove('success');
    }
});

//remove movie
removeIcons.forEach(icon => {
    icon.addEventListener('click', async (e) => {
        e.preventDefault();
        const movieId = icon.getAttribute('data-id');
        const genre = icon.getAttribute('data-genre');
        const movieRow = icon.closest('.movie-row');
        const movieTitle = movieRow.querySelector('td:nth-child(2)').textContent;

        //confirm deletion
        const confirmed = confirm(`Are you sure you want to remove "${movieTitle}" from ${genre}?`);
        if (!confirmed) return;

        try {//send request 
            const response = await fetch(`/services/${serviceId}/movies/${movieId}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ genre })
            });

            const result = await response.json();

            if (response.ok) {
                alert(`Movie "${movieTitle}" removed successfully!`);
                window.location.reload();
            } else {alert(`Error: ${result.message || 'Failed to remove movie'}`);}
        } catch (err) {
            console.error('Error removing movie:', err);
            alert('An error occurred while removing the movie');
        }
    });
});

// allow Enter key for genre input
newGenreInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {addGenreBtn.click();}
});

// allow Enter key for movie title (Tab to next field)
movieTitleInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {movieDescriptionInput.focus();}
});