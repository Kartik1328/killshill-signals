const app = require('./src/app');
const { startStatusCron } = require('./src/services/cronService');

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(`[server] Running on http://localhost:${PORT}`);
  startStatusCron();
});
