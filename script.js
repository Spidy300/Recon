// --- CONFIGURATION ---
const ANILIST_API = "https://graphql.anilist.co";
const EPISODES_PER_PAGE = 24;

// Multiple streaming domains as fallbacks
const STREAMING_SOURCES = [
    {
        name: "StreamWish",
        domains: [
            "https://streamwish.to",
            "https://swatchseries.to",
            "https://embedwish.com"
        ],
        patterns: [
            `/e/{title}-episode-{episode}`,
            `/e/{title}-ep-{episode}`,
            `/e/{title}-{episode}`,
            `/e/{title}-episode-{episode}-english-subbed`,
            `/e/{title}-ep-{episode}-english-subbed`
        ]
    },
    {
        name: "VidStreaming",
        domains: ["https://gogoplay.io"],
        patterns: [
            `/videos/{title}-episode-{episode}`,
            `/videos/{title}-ep-{episode}`
        ]
    }
];

// --- STATE MANAGEMENT ---
let currentAnime = null;
let currentEpisode = 1;
let episodeOffset = 0;
let currentSourceIndex = 0;
let currentPatternIndex = 0;

// --- DOM ELEMENTS ---
const searchInput = document.getElementById('search-input');
const searchButton = document.getElementById('search-button');
const resultsGrid = document.getElementById('results-grid');
const watchSection = document.getElementById('watch-section');
const animeTitle = document.getElementById('anime-title');
const animeDescription = document.getElementById('anime-description');
const episodeList = document.getElementById('episode-list');
const videoPlayer = document.getElementById('video-player');
const prevEpisodesBtn = document.getElementById('prev-episodes');
const nextEpisodesBtn = document.getElementById('next-episodes');
const episodeRange = document.getElementById('episode-range');

// --- UTILITY FUNCTIONS ---
function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message fade-in';
    errorDiv.innerHTML = `<i class="fas fa-exclamation-circle"></i> ${message}`;
    
    document.body.appendChild(errorDiv);
    
    setTimeout(() => {
        if (errorDiv.parentNode) {
            errorDiv.parentNode.removeChild(errorDiv);
        }
    }, 5000);
}

function showSuccess(message) {
    const successDiv = document.createElement('div');
    successDiv.className = 'success-message fade-in';
    successDiv.innerHTML = `<i class="fas fa-check-circle"></i> ${message}`;
    
    document.body.appendChild(successDiv);
    
    setTimeout(() => {
        if (successDiv.parentNode) {
            successDiv.parentNode.removeChild(successDiv);
        }
    }, 3000);
}

function showLoading(element) {
    element.innerHTML = '<div class="spinner"></div>';
}

function clearElement(element) {
    element.innerHTML = '';
}

function cleanTitle(title) {
    return title.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '')
        .replace(/'/g, '');
}

// --- ANILIST API FUNCTIONS ---
async function searchAniList(query) {
    const graphqlQuery = `
        query ($search: String) {
            Page (page: 1, perPage: 20) {
                media (search: $search, type: ANIME, sort: POPULARITY_DESC) {
                    id
                    title {
                        romaji
                        english
                    }
                    coverImage {
                        large
                    }
                    description(asHtml: false)
                }
            }
        }
    `;

    const options = {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        body: JSON.stringify({
            query: graphqlQuery,
            variables: { search: query }
        })
    };

    try {
        const response = await fetch(ANILIST_API, options);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.errors) {
            throw new Error(data.errors[0].message);
        }
        
        return data.data.Page.media;
    } catch (error) {
        console.error("Error searching AniList:", error);
        showError("Failed to search. Please check your connection and try again.");
        return null;
    }
}

async function getAnimeDetails(animeId) {
    const graphqlQuery = `
        query ($id: Int) {
            Media (id: $id, type: ANIME) {
                id
                title {
                    romaji
                    english
                }
                description(asHtml: false)
                episodes
                coverImage {
                    large
                }
                status
                averageScore
            }
        }
    `;

    const options = {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        body: JSON.stringify({
            query: graphqlQuery,
            variables: { id: animeId }
        })
    };

    try {
        const response = await fetch(ANILIST_API, options);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.errors) {
            throw new Error(data.errors[0].message);
        }
        
        return data.data.Media;
    } catch (error) {
        console.error("Error getting anime details:", error);
        showError("Failed to load anime details. Please try again.");
        return null;
    }
}

// --- STREAMING SOURCE FUNCTIONS ---
function generateStreamUrl(animeTitle, episodeNumber, sourceIndex = 0, patternIndex = 0) {
    if (sourceIndex >= STREAMING_SOURCES.length) {
        return null; // No more sources to try
    }

    const source = STREAMING_SOURCES[sourceIndex];
    const domain = source.domains[0]; // Use primary domain for each source
    const pattern = source.patterns[patternIndex];
    
    const cleanAnimeTitle = cleanTitle(animeTitle);
    
    const url = pattern
        .replace(/{title}/g, cleanAnimeTitle)
        .replace(/{episode}/g, episodeNumber);
    
    return domain + url;
}

function createVideoEmbed(animeTitle, episodeNumber, sourceIndex = 0, patternIndex = 0) {
    const streamUrl = generateStreamUrl(animeTitle, episodeNumber, sourceIndex, patternIndex);
    
    if (!streamUrl) {
        return `
            <div class="error-message">
                <i class="fas fa-exclamation-triangle"></i>
                <p>No streaming sources available for this episode.</p>
            </div>
        `;
    }

    const source = STREAMING_SOURCES[sourceIndex];
    
    return `
        <div class="video-embed-container">
            <div class="source-info">
                <span>Using: ${source.name} (Pattern ${patternIndex + 1})</span>
                <div class="source-controls">
                    <button class="source-btn" onclick="tryNextPattern('${animeTitle}', ${episodeNumber})">
                        <i class="fas fa-sync-alt"></i> Try Another Pattern
                    </button>
                    <button class="source-btn" onclick="tryNextSource('${animeTitle}', ${episodeNumber})">
                        <i class="fas fa-server"></i> Try Another Source
                    </button>
                </div>
            </div>
            <div class="embed-wrapper">
                <iframe 
                    src="${streamUrl}"
                    allowfullscreen
                    scrolling="no"
                    allow="autoplay; encrypted-media"
                    title="${source.name} Player - ${animeTitle} Episode ${episodeNumber}"
                ></iframe>
            </div>
            <div class="external-link">
                <a href="${streamUrl}" target="_blank" rel="noopener noreferrer">
                    <i class="fas fa-external-link-alt"></i> Open in ${source.name}
                </a>
            </div>
        </div>
    `;
}

// Global functions for pattern/source switching
window.tryNextPattern = function(animeTitle, episodeNumber) {
    currentPatternIndex = (currentPatternIndex + 1) % STREAMING_SOURCES[currentSourceIndex].patterns.length;
    if (currentPatternIndex === 0) {
        // If we've cycled through all patterns, try next source
        tryNextSource(animeTitle, episodeNumber);
    } else {
        playEpisode(animeTitle, episodeNumber, currentSourceIndex, currentPatternIndex);
    }
};

window.tryNextSource = function(animeTitle, episodeNumber) {
    currentSourceIndex = (currentSourceIndex + 1) % STREAMING_SOURCES.length;
    currentPatternIndex = 0;
    playEpisode(animeTitle, episodeNumber, currentSourceIndex, currentPatternIndex);
};

// --- EVENT LISTENERS ---
searchButton.addEventListener('click', handleSearch);

searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        handleSearch();
    }
});

prevEpisodesBtn.addEventListener('click', () => {
    if (episodeOffset >= EPISODES_PER_PAGE) {
        episodeOffset -= EPISODES_PER_PAGE;
        renderEpisodes();
    }
});

nextEpisodesBtn.addEventListener('click', () => {
    if (currentAnime && episodeOffset + EPISODES_PER_PAGE < currentAnime.episodes) {
        episodeOffset += EPISODES_PER_PAGE;
        renderEpisodes();
    }
});

// --- SEARCH HANDLER ---
async function handleSearch() {
    const query = searchInput.value.trim();
    if (!query) {
        showError("Please enter a search term");
        return;
    }

    showLoading(resultsGrid);
    watchSection.style.display = "none";

    const results = await searchAniList(query);
    displaySearchResults(results);
}

// --- RENDER FUNCTIONS ---
function displaySearchResults(results) {
    clearElement(resultsGrid);

    if (!results || results.length === 0) {
        resultsGrid.innerHTML = `
            <div class="error-message fade-in" style="grid-column: 1 / -1;">
                <i class="fas fa-search"></i> No results found. Try a different search term.
            </div>
        `;
        return;
    }

    results.forEach(anime => {
        const card = document.createElement('div');
        card.className = 'result-card fade-in';
        const description = anime.description 
            ? anime.description.replace(/<[^>]*>/g, '').substring(0, 100) + '...'
            : 'No description available';
        
        card.innerHTML = `
            <img src="${anime.coverImage.large}" alt="${anime.title.romaji}" loading="lazy">
            <div class="card-content">
                <h3>${anime.title.romaji}</h3>
                <p>${description}</p>
            </div>
        `;
        card.addEventListener('click', () => loadAnime(anime.id));
        resultsGrid.appendChild(card);
    });
}

async function loadAnime(animeId) {
    watchSection.style.display = "block";
    animeTitle.textContent = "Loading...";
    animeDescription.textContent = "";
    clearElement(episodeList);
    videoPlayer.style.display = "none";
    document.querySelector('.player-placeholder').style.display = "flex";
    document.querySelector('.player-placeholder').innerHTML = `
        <i class="fas fa-spinner fa-spin"></i>
        <p>Loading anime details...</p>
    `;
    
    // Reset streaming source and pattern
    currentSourceIndex = 0;
    currentPatternIndex = 0;
    
    // Reset episode navigation
    episodeOffset = 0;
    currentEpisode = 1;
    
    // Scroll to watch section
    watchSection.scrollIntoView({ behavior: 'smooth' });

    const details = await getAnimeDetails(animeId);

    if (!details) {
        animeTitle.textContent = "Error loading details";
        document.querySelector('.player-placeholder').innerHTML = `
            <i class="fas fa-exclamation-triangle"></i>
            <p>Failed to load anime details</p>
        `;
        return;
    }

    currentAnime = details;
    animeTitle.textContent = details.title.romaji || details.title.english;
    
    const cleanDescription = details.description 
        ? details.description.replace(/<[^>]*>/g, '')
        : "No description available.";
    animeDescription.textContent = cleanDescription.length > 300 
        ? cleanDescription.substring(0, 300) + '...' 
        : cleanDescription;

    renderEpisodes();
}

function renderEpisodes() {
    clearElement(episodeList);
    
    if (!currentAnime.episodes) {
        episodeList.innerHTML = `
            <div class="error-message fade-in" style="grid-column: 1 / -1;">
                Episode information not available for this anime.
            </div>
        `;
        updateEpisodeNav();
        return;
    }

    // Calculate episode range for current page
    const startEpisode = episodeOffset + 1;
    const endEpisode = Math.min(episodeOffset + EPISODES_PER_PAGE, currentAnime.episodes);
    
    // Update episode range display
    episodeRange.textContent = `Episodes ${startEpisode}-${endEpisode}`;
    
    for (let i = startEpisode; i <= endEpisode; i++) {
        const button = document.createElement('button');
        button.className = 'episode-btn fade-in';
        if (i === currentEpisode) button.classList.add('active');
        button.textContent = i;
        button.dataset.episodeNumber = i;

        button.addEventListener('click', (e) => {
            document.querySelectorAll('.episode-btn').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
            currentEpisode = i;
            playEpisode(currentAnime.title.english || currentAnime.title.romaji, i);
        });
        episodeList.appendChild(button);
    }

    updateEpisodeNav();
}

function updateEpisodeNav() {
    if (!currentAnime || !currentAnime.episodes) {
        prevEpisodesBtn.disabled = true;
        nextEpisodesBtn.disabled = true;
        return;
    }

    prevEpisodesBtn.disabled = episodeOffset === 0;
    nextEpisodesBtn.disabled = episodeOffset + EPISODES_PER_PAGE >= currentAnime.episodes;
}

async function playEpisode(animeTitle, episodeNumber, sourceIndex = 0, patternIndex = 0) {
    console.log(`Loading: ${animeTitle} Episode ${episodeNumber} from source ${sourceIndex}, pattern ${patternIndex}`);
    
    // Show loading state
    document.querySelector('.player-placeholder').innerHTML = `
        <div class="spinner"></div>
        <p>Loading episode from ${STREAMING_SOURCES[sourceIndex].name}...</p>
        <small>Trying pattern ${patternIndex + 1} of ${STREAMING_SOURCES[sourceIndex].patterns.length}</small>
    `;
    document.querySelector('.player-placeholder').style.display = "flex";
    videoPlayer.style.display = "none";
    
    try {
        // Use embed as primary method
        const embedHtml = createVideoEmbed(animeTitle, episodeNumber, sourceIndex, patternIndex);
        videoPlayer.innerHTML = embedHtml;
        document.querySelector('.player-placeholder').style.display = "none";
        videoPlayer.style.display = "block";
        
        // Add fade-in effect
        videoPlayer.classList.add('fade-in');
        
        showSuccess(`Loaded from ${STREAMING_SOURCES[sourceIndex].name}`);
        
    } catch (error) {
        console.error("Error loading video:", error);
        document.querySelector('.player-placeholder').innerHTML = `
            <i class="fas fa-exclamation-triangle"></i>
            <p>Failed to load episode. Try another pattern or source.</p>
            <div style="margin-top: 1rem; display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center;">
                <button class="nav-btn" onclick="tryNextPattern('${animeTitle}', ${episodeNumber})">
                    <i class="fas fa-sync-alt"></i> Try Next Pattern
                </button>
                <button class="nav-btn" onclick="tryNextSource('${animeTitle}', ${episodeNumber})">
                    <i class="fas fa-server"></i> Try Next Source
                </button>
            </div>
        `;
        document.querySelector('.player-placeholder').style.display = "flex";
        videoPlayer.style.display = "none";
    }
}

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    // Set a default search on initial load
    searchInput.value = "One Piece";
    
    // Add a slight delay for better UX
    setTimeout(() => {
        if (searchInput.value.trim()) {
            handleSearch();
        }
    }, 500);
    
    console.log("Recon initialized successfully!");
});

// --- DEBUG FUNCTIONS ---
window.debugRecon = {
    getCurrentState: () => ({
        currentAnime,
        currentEpisode,
        episodeOffset,
        currentSourceIndex,
        currentPatternIndex,
        EPISODES_PER_PAGE,
        STREAMING_SOURCES
    }),
    
    testUrlGeneration: (animeTitle = "Naruto", episodeNumber = 1) => {
        const results = [];
        STREAMING_SOURCES.forEach((source, sIndex) => {
            source.patterns.forEach((pattern, pIndex) => {
                const url = generateStreamUrl(animeTitle, episodeNumber, sIndex, pIndex);
                results.push({
                    source: source.name,
                    pattern: pIndex,
                    url: url
                });
            });
        });
        console.table(results);
        return results;
    },
    
    simulateError: () => {
        showError("This is a test error message");
    }
};