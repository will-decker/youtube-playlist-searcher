import { resolveTranscript } from '../../lib/transcriptPipeline';

export default async function handler(req, res) {
    const { videoId } = req.query;

    if (!videoId || typeof videoId !== 'string') {
        return res.status(400).json({
            status: 'error',
            source: 'request',
            transcript: [],
            message: 'A videoId query parameter is required.',
        });
    }

    try {
        const result = await resolveTranscript(videoId);
        const statusCode = result.status === 'error' ? 502 : 200;

        return res.status(statusCode).json(result);
    } catch (error) {
        console.warn('Transcript Fetch Error:', error.message);
        return res.status(500).json({
            status: 'error',
            source: 'server',
            transcript: [],
            message: 'Transcript lookup failed unexpectedly.',
        });
    }
}
