export const metadata = {
  title: 'Alma - Centro de Belleza y Estética | Turnos Online',
  description: 'Reservá tu turno de Depilación, Manicuria y Pedicuria en Alma.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body className="bg-stone-50 text-stone-800 antialiased selection:bg-rose-200">
        {children}
      </body>
    </html>
  );
}
