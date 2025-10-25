const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Proxy endpoint
app.get('/proxy/*', async (req, res) => {
    try {
        // Extract the target URL from the path
        const targetUrl = req.params[0] + '?' + new URLSearchParams(req.query).toString();
        console.log('Proxying to:', targetUrl);
        
        const response = await fetch(targetUrl);
        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Proxy server running on http://localhost:${PORT}`);
});