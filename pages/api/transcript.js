import { YoutubeTranscript } from 'youtube-transcript';

export default async function handler(req, res) {
    const { videoId } = req.query;

    try {
        const transcript = await YoutubeTranscript.fetchTranscript(videoId);

        if (!transcript || transcript.length === 0) {
            // Fallback or explicit 404
            return res.status(404).json({ error: 'No transcript found for this video.' });
        }

        res.status(200).json(transcript);
    } catch (error) {
        console.warn('Transcript Fetch Error:', error.message);
        // Return 404 for any fetch error to keep UI clean
        res.status(404).json({ error: 'Transcript unavailable.' });
    }
}
