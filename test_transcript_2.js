const { YoutubeTranscript } = require('youtube-transcript');

async function test() {
    try {
        console.log('Fetching for M7lc1UVf-VE...');
        const transcript = await YoutubeTranscript.fetchTranscript('M7lc1UVf-VE');
        console.log('Success:', transcript.length, 'lines');
        if (transcript.length > 0) console.log(transcript[0]);
    } catch (e) {
        console.error('Error:', e);
    }
}

test();
