const fs = require( fs );
const lines = fs.readFileSync( src/App.tsx ,  utf8 ).split( \n );
const block = lines.slice(147, 165);
lines.splice(147, 18);
const idx = lines.findIndex((l) => l.includes( const [showSplash, setShowSplash] ));
if (idx === -1) {
  console.error( showSplash not found );
  process.exit(1);
}
lines.splice(idx + 1, 0,   , ...block);
fs.writeFileSync( src/App.tsx , lines.join( \n ),  utf8 );
console.log( MOVED_TO_LINE_  + (idx + 1));
