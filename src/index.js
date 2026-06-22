const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const path = require('path');
const killPort = require('kill-port');

require('dotenv').config();

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3001;

const checkPort = async (port, maxPort = 65535) => {

    if (port > maxPort) {
        throw new Error("No available ports found");
    }

    try {
        await killPort(port, "tcp");
        await killPort(port, "udp");
        return port;
    } catch (err) {
        return checkPort(port + 1, maxPort);
    }
};

(async () => {
    const safePort = await checkPort(PORT);
    const getPort = (await import('get-port')).default; // dynamic import
    const final_port = await getPort({ port: safePort });

    console.log(`Port ${final_port} is free. Ready to start server.`);

    // Middleware
    app.use(cors({ origin: `http://localhost:${final_port}` }));
    app.use(express.json());
    app.use(morgan('dev'));

    // Routes
    app.use('/api/items', require('./routes/items'));
    app.use('/api/stats', require('./routes/stats'));

    // New API Endpoint: AssessmentApiTest
    const axios = require('axios');
    const handleAssessmentApiTest = async (req, res) => {
        try {
            console.log("Fetching smart contract data...");
            const rpcUrl = "https://ethereum-rpc.publicnode.com";
            const usdtAddress = "0xdAC17F958D2ee523a2206206994597C13D831ec7";

            const namePayload = {
                jsonrpc: "2.0",
                method: "eth_call",
                params: [{ to: usdtAddress, data: "0x06fdde03" }, "latest"],
                id: 1
            };

            const symbolPayload = {
                jsonrpc: "2.0",
                method: "eth_call",
                params: [{ to: usdtAddress, data: "0x95d89b41" }, "latest"],
                id: 2
            };

            const totalSupplyPayload = {
                jsonrpc: "2.0",
                method: "eth_call",
                params: [{ to: usdtAddress, data: "0x18160ddd" }, "latest"],
                id: 3
            };

            const [nameRes, symbolRes, supplyRes] = await Promise.all([
                axios.post(rpcUrl, namePayload),
                axios.post(rpcUrl, symbolPayload),
                axios.post(rpcUrl, totalSupplyPayload)
            ]);

            if (nameRes.data.error || symbolRes.data.error || supplyRes.data.error) {
                const errMsg = JSON.stringify(nameRes.data.error || symbolRes.data.error || supplyRes.data.error);
                throw new Error("RPC Error: " + errMsg);
            }

            const decodeABIString = (hex) => {
                if (!hex || hex === '0x') return '';
                const cleaned = hex.startsWith('0x') ? hex.slice(2) : hex;
                if (cleaned.length < 128) return '';
                const lengthHex = cleaned.slice(64, 128);
                const length = parseInt(lengthHex, 16);
                const stringBytesHex = cleaned.slice(128, 128 + length * 2);
                return Buffer.from(stringBytesHex, 'hex').toString('utf8');
            };

            const decodeABIUint256 = (hex) => {
                if (!hex || hex === '0x') return 0n;
                const cleaned = hex.startsWith('0x') ? hex.slice(2) : hex;
                return BigInt('0x' + cleaned);
            };

            const name = decodeABIString(nameRes.data.result);
            const symbol = decodeABIString(symbolRes.data.result);
            const totalSupply = decodeABIUint256(supplyRes.data.result).toString();

            const result = {
                success: true,
                contractAddress: usdtAddress,
                name,
                symbol,
                totalSupply
            };

            console.log("----------------------------------------");
            console.log("Successfully Fetched Data:");
            console.log(`Contract: ${usdtAddress}`);
            console.log(`Token Name: ${name}`);
            console.log(`Token Symbol: ${symbol}`);
            console.log(`Total Supply: ${totalSupply}`);
            console.log("----------------------------------------");

            return res.json(result);
        } catch (err) {
            console.error("Error fetching smart contract data:", err.message);
            return res.status(500).json({
                success: false,
                error: err.message
            });
        }
    };

    app.get('/assessmentApiTest', handleAssessmentApiTest);
    app.get('/api/assessmentApiTest', handleAssessmentApiTest);

    require('./config/dbHandler.js').connect();

    /**
     * @route    [HTTP_METHOD] /api/endpoint
     * @desc     [Short summary of what this endpoint does, e.g., Reads or sets value in smart contract]
     * @author   [Your Name]
     * @access   [public/private/auth-required]
     * @param    {Request}  req  - Express request object. [Describe relevant body/query/params fields]
     * @param    {Response} res  - Express response object.
     * @returns  {JSON}          [Describe the JSON structure returned]
     * @throws   [Error conditions, e.g., 400 on invalid input, 500 on contract failure]
     *
     * @example
     * // Example request
     * curl -X POST http://localhost:3001/contract/value -H "Content-Type: application/json" -d '{"value": 42}'
     *
     * // Example response
     * {
     *   "message": "Value updated",
     *   "txHash": "0x..."
     * }
     */

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
        app.use(express.static('client/build'));
        app.get('*', (req, res) => {
            res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html'));
        });
    }

    // Start server
    app.listen(final_port, () => {
        console.log(`Backend running on http://localhost:${final_port}`);
    });
})();