const test = require('node:test');
const assert = require('node:assert');
const parse = require('../js/commands.js');

test('every order listed on the Help page is recognised', () => {
  const cases = { 'Find groups in Nairobi': 'find', 'Find 30 groups in Nairobi for the concert': 'find', 'Pause campaign': 'pause',
    'Resume campaign': 'resume', 'Stop campaign': 'stop', 'Set interval to 5 minutes': 'interval', 'Analyse performance': 'analyse',
    'Launch campaign': 'resume', 'Status report': 'status', 'please pause the campaign.': 'pause' };
  for (const [text, name] of Object.entries(cases)) assert.strictEqual(parse(text)?.name, name, text);
  assert.strictEqual(parse('set interval to 5 minutes').value, 5);
});

test('questions and negations never control a campaign', () => {
  for (const text of ['how do I stop people ignoring my posts?', "don't pause the campaign", 'do not stop', 'should we resume?',
    'write a post to send to members', 'what interval is best, 5 or 10?', 'find a slogan for my food festival', 'start a poem about Nairobi',
    'analyse this idea: free tickets', 'stop using emojis in the copy'])
    assert.strictEqual(parse(text), null, text);
});
