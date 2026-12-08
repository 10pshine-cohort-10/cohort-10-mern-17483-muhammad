export function health(_req, res) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ data: { status: 'ok' } });
}
