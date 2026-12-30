const fs = require('fs');
require("colors")

async function removeDuplicateLines(filePath) {
  try {
    await wait(80*1000)
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');

    let uniqueChars = [...new Set(lines)];


    const modifiedContent = uniqueChars.join('\n');
    fs.writeFileSync(filePath, modifiedContent, 'utf-8');

    console.log(`[${"ANTI DUPLICATE".yellow}] Removed ${lines.length - uniqueChars.length} duplicate lines from ${filePath}`);
  } catch (error) {
    console.error(`[${"ANTI DUPLICATE".yellow}] Error while removing duplicate lines: ${error}`);
  }
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = removeDuplicateLines;
