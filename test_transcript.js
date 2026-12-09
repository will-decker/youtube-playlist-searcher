const { YoutubeTranscript } = require('youtube-transcript');

async function test() {
    try {
        const transcript = await YoutubeTranscript.fetchTranscript('dQw4w9WgXcQ');
        console.log('Success:', transcript.length, 'lines');
    } catch (e) {
        console.error('Error:', e);
    }
}

test();
