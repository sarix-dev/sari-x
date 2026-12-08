import fs from  fs ;
let s = fs.readFileSync( src/App.tsx ,  utf8 );
s = s.replace(/addListener\(\s*backButton\s*,/g, "addListener( backButton ,");
s = s.replace(/!==\s*home\b/g, "!==  home ");
s = s.replace(/setActiveTab\(\s*home\s*\)/g, "setActiveTab( home )");
fs.writeFileSync( src/App.tsx , s);
