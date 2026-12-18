// Appka leží vnútri repa webu (mobile/skener). Metro nesmie brať balíky z
// node_modules webu o dva priečinky vyššie — inak by sa do appky dostal druhý
// React a natívny build by spadol.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];

module.exports = config;
