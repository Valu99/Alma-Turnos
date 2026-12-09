'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Clock, CheckCircle2, Sparkles, Trash2, Lock, Copy, Check,
  MessageCircle, ChevronRight, ChevronLeft, AlertCircle, Edit3
} from 'lucide-react';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const ALIAS_MP = 'alma2382';
const WHATSAPP_CENTRO = '5491156261867';
const CLAVE_ADMIN = 'alma2026';

export default function AlmaTurnosApp() {
  const [vista, setVista] = useState('cliente'); // 'cliente' | 'admin'
  const [adminAutenticado, setAdminAutenticado] = useState(false);
  const [claveInput, setClaveInput] = useState('');

  // Datos de Supabase
  const [servicios, setServicios] = useState([]);
  const [profesionales, setProfesionales] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Estado reserva cliente
  const [paso, setPaso] = useState(1);
  const [categoriaActiva, setCategoriaActiva] = useState('Depilación');
  const [carrito, setCarrito] = useState([]);
  const [metodoPago, setMetodoPago] = useState('Efectivo');
  const [fechaSeleccionada, setFechaSeleccionada] = useState('');
  const [profesionalSeleccionada, setProfesionalSeleccionada] = useState('cualquiera');
  const [horaSeleccionada, setHoraSeleccionada] = useState('');
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [reservaConfirmada, setReservaConfirmada] = useState(null);
  const [aliasCopiado, setAliasCopiado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Estado Admin
  const [fechaAdmin, setFechaAdmin] = useState(() => new Date().toISOString().split('T')[0]);
  const [tabAdmin, setTabAdmin] = useState('agenda'); // 'agenda' | 'servicios'
  const [editandoServicio, setEditandoServicio] = useState(null);

  useEffect(() => {
    const hoy = new Date();
    if (hoy.getDay() === 0) hoy.setDate(hoy.getDate() + 1);
    setFechaSeleccionada(hoy.toISOString().split('T')[0]);
    cargarDatos();
  }, []);

  async function cargarDatos() {
    if (!supabase) {
      setCargando(false);
      return;
    }
    setCargando(true);
    const [resServ, resProf, resTurnos] = await Promise.all([
      supabase.from('servicios').select('*').eq('activo', true).order('id'),
      supabase.from('profesionales').select('*').eq('activa', true).order('id'),
      supabase.from('turnos').select('*').neq('estado', 'Cancelado')
    ]);
    if (resServ.data) setServicios(resServ.data);
    if (resProf.data) setProfesionales(resProf.data);
    if (resTurnos.data) setTurnos(resTurnos.data);
    setCargando(false);
  }

  const duracionTotal = useMemo(
    () => carrito.reduce((acc, s) => acc + s.duracion_min, 0),
    [carrito]
  );

  const requiereSoloEfectivo = useMemo(
    () => carrito.some((s) => s.solo_efectivo),
    [carrito]
  );

  const sinEleccionProfesional = useMemo(
    () => carrito.some((s) => s.sin_eleccion_profesional),
    [carrito]
  );

  useEffect(() => {
    if (requiereSoloEfectivo) setMetodoPago('Efectivo');
  }, [requiereSoloEfectivo]);

  useEffect(() => {
    if (sinEleccionProfesional) setProfesionalSeleccionada('cualquiera');
  }, [sinEleccionProfesional]);

  const totalPagar = useMemo(() => {
    return carrito.reduce((acc, s) => {
      if (metodoPago === 'Efectivo' || !s.precio_lista) return acc + s.precio_efectivo;
      return acc + s.precio_lista;
    }, 0);
  }, [carrito, metodoPago]);

  const montoSena = Math.round(totalPagar * 0.5);

  const profesionalesCompatibles = useMemo(() => {
    const categoriasRequeridas = [...new Set(carrito.map((s) => s.categoria))];
    return profesionales.filter((prof) =>
      categoriasRequeridas.every((cat) => prof.especialidades.includes(cat))
    );
  }, [carrito, profesionales]);

  const diaSemanaSeleccionado = useMemo(() => {
    if (!fechaSeleccionada) return null;
    const [y, m, d] = fechaSeleccionada.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  }, [fechaSeleccionada]);

  const errorDiaPromo = useMemo(() => {
    if (diaSemanaSeleccionado === null) return null;
    if (diaSemanaSeleccionado === 0) return 'Los domingos el centro permanece cerrado.';
    for (const s of carrito) {
      if (s.dias_promo && s.dias_promo.length > 0 && !s.dias_promo.includes(diaSemanaSeleccionado)) {
        const nombresDias = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado' };
        const permitidos = s.dias_promo.map((d) => nombresDias[d]).join(' y ');
        return `"${s.nombre}" es válida únicamente los días ${permitidos}.`;
      }
    }
    return null;
  }, [carrito, diaSemanaSeleccionado]);

  const horariosDisponibles = useMemo(() => {
    if (!fechaSeleccionada || errorDiaPromo || duracionTotal === 0 || profesionalesCompatibles.length === 0) {
      return [];
    }

    const inicioMin = 9 * 60 + 30; // 09:30
    const finMin = diaSemanaSeleccionado === 6 ? 15 * 60 : 18 * 60 + 30; // Sab 15:00, L-V 18:30
    const turnosDelDia = turnos.filter((t) => t.fecha === fechaSeleccionada);

    const aMinutos = (horaStr) => {
      const [h, m] = horaStr.split(':').map(Number);
      return h * 60 + m;
    };

    const aTextoHora = (mins) => {
      const h = String(Math.floor(mins / 60)).padStart(2, '0');
      const m = String(mins % 60).padStart(2, '0');
      return `${h}:${m}`;
    };

    const slots = [];
    for (let t = inicioMin; t + duracionTotal <= finMin; t += 15) {
      const tFin = t + duracionTotal;

      const candidatas =
        profesionalSeleccionada === 'cualquiera'
          ? profesionalesCompatibles
          : profesionalesCompatibles.filter((p) => String(p.id) === String(profesionalSeleccionada));

      const hayAlguienLibre = candidatas.some((prof) => {
        const ocupados = turnosDelDia.filter((turno) => turno.profesional_id === prof.id);
        return !ocupados.some((oc) => {
          const ocIni = aMinutos(oc.hora_inicio);
          const ocFin = aMinutos(oc.hora_fin);
          return t < ocFin && tFin > ocIni;
        });
      });

      if (hayAlguienLibre) {
        slots.push(aTextoHora(t));
      }
    }
    return slots;
  }, [
    fechaSeleccionada,
    errorDiaPromo,
    duracionTotal,
    profesionalesCompatibles,
    diaSemanaSeleccionado,
    turnos,
    profesionalSeleccionada
  ]);

  function toggleServicio(servicio) {
    const existe = carrito.find((s) => s.id === servicio.id);
    if (existe) {
      setCarrito(carrito.filter((s) => s.id !== servicio.id));
    } else {
      setCarrito([...carrito, servicio]);
    }
  }

  async function confirmarReserva(e) {
    e.preventDefault();
    if (!clienteNombre.trim() || !clienteTelefono.trim() || !horaSeleccionada) return;
    setGuardando(true);

    const [h, m] = horaSeleccionada.split(':').map(Number);
    const inicioMin = h * 60 + m;
    const finMin = inicioMin + duracionTotal;
    const horaFin = `${String(Math.floor(finMin / 60)).padStart(2, '0')}:${String(finMin % 60).padStart(2, '0')}`;

    let profAsignada = null;
    if (profesionalSeleccionada !== 'cualquiera') {
      profAsignada = profesionalesCompatibles.find((p) => String(p.id) === String(profesionalSeleccionada));
    } else {
      const turnosDelDia = turnos.filter((t) => t.fecha === fechaSeleccionada);
      const aMin = (hs) => {
        const [hh, mm] = hs.split(':').map(Number);
        return hh * 60 + mm;
      };
      profAsignada = profesionalesCompatibles.find((prof) => {
        const ocupados = turnosDelDia.filter((t) => t.profesional_id === prof.id);
        return !ocupados.some((oc) => inicioMin < aMin(oc.hora_fin) && finMin > aMin(oc.hora_inicio));
      });
    }

    const nuevoTurno = {
      fecha: fechaSeleccionada,
      hora_inicio: horaSeleccionada,
      hora_fin: horaFin,
      profesional_id: profAsignada ? profAsignada.id : null,
      cliente_nombre: clienteNombre.trim(),
      cliente_telefono: clienteTelefono.trim(),
      servicios_json: carrito.map((s) => ({
        nombre: s.nombre,
        precio: metodoPago === 'Efectivo' || !s.precio_lista ? s.precio_efectivo : s.precio_lista,
        duracion: s.duracion_min
      })),
      metodo_pago: metodoPago,
      total: totalPagar,
      monto_sena: montoSena,
      estado: 'Pendiente de seña'
    };

    if (supabase) {
      const { data, error } = await supabase.from('turnos').insert([nuevoTurno]).select().single();
      if (!error && data) {
        setTurnos([...turnos, data]);
      }
    }

    setReservaConfirmada({
      ...nuevoTurno,
      profesional_nombre: profAsignada ? profAsignada.nombre : 'A asignar'
    });
    setGuardando(false);
  }

  function copiarAlias() {
    navigator.clipboard.writeText(ALIAS_MP);
    setAliasCopiado(true);
    setTimeout(() => setAliasCopiado(false), 2500);
  }

  function armarLinkWhatsapp(reserva) {
    const listaServ = reserva.servicios_json.map((s) => `• ${s.nombre}`).join('\n');
    const texto = `Hola Alma! 👋 Quiero confirmar mi turno:\n\n` +
      `👤 *Cliente:* ${reserva.cliente_nombre}\n` +
      `📅 *Fecha:* ${reserva.fecha.split('-').reverse().join('/')}\n` +
      `⏰ *Horario:* ${reserva.hora_inicio} hs\n` +
      `👩‍💼 *Profesional:* ${reserva.profesional_nombre}\n` +
      `💅 *Servicios:*\n${listaServ}\n\n` +
      `💳 *Forma de pago:* ${reserva.metodo_pago}\n` +
      `💰 *Total:* $${reserva.total.toLocaleString('es-AR')}\n` +
      `✅ *Seña (50%):* $${reserva.monto_sena.toLocaleString('es-AR')} (Alias: ${ALIAS_MP})\n\n` +
      `Te adjunto el comprobante de transferencia 👇`;
    return `https://wa.me/${WHATSAPP_CENTRO}?text=${encodeURIComponent(texto)}`;
  }

  async function cambiarEstadoTurno(id, nuevoEstado) {
    if (!supabase) return;
    await supabase.from('turnos').update({ estado: nuevoEstado }).eq('id', id);
    setTurnos(turnos.map((t) => (t.id === id ? { ...t, estado: nuevoEstado } : t)));
  }

  async function eliminarTurno(id) {
    if (!supabase || !window.confirm('¿Seguro que querés cancelar y liberar este turno?')) return;
    await supabase.from('turnos').delete().eq('id', id);
    setTurnos(turnos.filter((t) => t.id !== id));
  }

  async function guardarEdicionServicio(e) {
    e.preventDefault();
    if (!supabase || !editandoServicio) return;
    const { id, nombre, precio_efectivo, precio_lista, duracion_min } = editandoServicio;
    await supabase
      .from('servicios')
      .update({
        nombre,
        precio_efectivo: Number(precio_efectivo),
        precio_lista: precio_lista ? Number(precio_lista) : null,
        duracion_min: Number(duracion_min)
      })
      .eq('id', id);
    setServicios(servicios.map((s) => (s.id === id ? editandoServicio : s)));
    setEditandoServicio(null);
  }

  const categorias = ['Depilación', 'Manicuria', 'Pedicuria'];
  const serviciosFiltrados = servicios.filter((s) => s.categoria === categoriaActiva);
  const subcategorias = [...new Set(serviciosFiltrados.map((s) => s.subcategoria || 'General'))];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between">
          <div
            onClick={() => { setVista('cliente'); setReservaConfirmada(null); setPaso(1); }}
            className="cursor-pointer flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-serif text-xl font-bold">
              A
            </div>
            <div>
              <h1 className="font-serif text-xl font-semibold tracking-tight text-stone-900 leading-none">
                ALMA
              </h1>
              <p className="text-[11px] text-stone-500 tracking-wider uppercase mt-0.5">
                Centro de Belleza & Estética
              </p>
            </div>
          </div>

          <button
            onClick={() => setVista(vista === 'cliente' ? 'admin' : 'cliente')}
            className="text-xs font-medium px-3 py-1.5 rounded-full border border-stone-200 text-stone-600 hover:bg-stone-100 flex items-center gap-1.5 transition"
          >
            {vista === 'cliente' ? (
              <>
                <Lock className="w-3.5 h-3.5" /> Administración
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" /> Vista Clientas
              </>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 pb-32">
        {!supabase && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl mb-6 text-sm">
            <strong>Falta conectar Supabase:</strong> Asegurate de cargar las variables de entorno en Vercel.
          </div>
        )}

        {vista === 'admin' ? (
          !adminAutenticado ? (
            <div className="max-w-sm mx-auto bg-white p-6 rounded-2xl shadow-sm border border-stone-200 mt-8">
              <h2 className="text-lg font-semibold text-stone-900 mb-1">Panel de Administración</h2>
              <p className="text-xs text-stone-500 mb-4">Ingresá la clave del centro para gestionar turnos y precios.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (claveInput === CLAVE_ADMIN) setAdminAutenticado(true);
                  else alert('Clave incorrecta');
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  placeholder="Contraseña"
                  value={claveInput}
                  onChange={(e) => setClaveInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-rose-500"
                />
                <button
                  type="submit"
                  className="w-full bg-stone-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-stone-800"
                >
                  Ingresar
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-stone-200">
                <div className="flex gap-2">
                  <button
                    onClick={() => setTabAdmin('agenda')}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                      tabAdmin === 'agenda' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    Agenda de Turnos
                  </button>
                  <button
                    onClick={() => setTabAdmin('servicios')}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                      tabAdmin === 'servicios' ? 'bg-rose-600 text-white' : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    Precios y Duración
                  </button>
                </div>

                {tabAdmin === 'agenda' && (
                  <input
                    type="date"
                    value={fechaAdmin}
                    onChange={(e) => setFechaAdmin(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-stone-300 text-sm font-medium"
                  />
                )}
              </div>

              {tabAdmin === 'agenda' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {profesionales.map((prof) => {
                      const turnosProf = turnos
                        .filter((t) => t.fecha === fechaAdmin && t.profesional_id === prof.id)
                        .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));

                      return (
                        <div key={prof.id} className="bg-white rounded-2xl border border-stone-200 p-4">
                          <div className="flex items-center justify-between border-b border-stone-100 pb-3 mb-3">
                            <div>
                              <h3 className="font-semibold text-stone-900">{prof.nombre}</h3>
                              <p className="text-[11px] text-stone-500">{prof.especialidades.join(' • ')}</p>
                            </div>
                            <span className="text-xs font-semibold bg-rose-50 text-rose-700 px-2.5 py-1 rounded-full">
                              {turnosProf.length} turnos
                            </span>
                          </div>

                          {turnosProf.length === 0 ? (
                            <p className="text-xs text-stone-400 text-center py-8">Sin turnos agendados</p>
                          ) : (
                            <div className="space-y-3">
                              {turnosProf.map((t) => (
                                <div key={t.id} className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-stone-900">
                                      {t.hora_inicio.slice(0, 5)} - {t.hora_fin.slice(0, 5)}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                        t.estado === 'Confirmado'
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : 'bg-amber-100 text-amber-700'
                                      }`}
                                    >
                                      {t.estado}
                                    </span>
                                  </div>
                                  <p className="font-medium text-stone-800">{t.cliente_nombre}</p>
                                  <p className="text-stone-500">{t.cliente_telefono}</p>
                                  <div className="text-stone-600 pt-1 border-t border-stone-200">
                                    {t.servicios_json?.map((s, idx) => (
                                      <div key={idx}>• {s.nombre}</div>
                                    ))}
                                  </div>
                                  <div className="flex items-center justify-between pt-1 font-medium text-stone-800">
                                    <span>{t.metodo_pago}: ${t.total.toLocaleString('es-AR')}</span>
                                    <span>Seña: ${t.monto_sena.toLocaleString('es-AR')}</span>
                                  </div>
                                  <div className="flex gap-1.5 pt-2">
                                    {t.estado !== 'Confirmado' && (
                                      <button
                                        onClick={() => cambiarEstadoTurno(t.id, 'Confirmado')}
                                        className="flex-1 bg-emerald-600 text-white py-1.5 rounded-lg font-medium hover:bg-emerald-700"
                                      >
                                        Confirmar Seña
                                      </button>
                                    )}
                                    <button
                                      onClick={() => eliminarTurno(t.id)}
                                      className="px-2.5 py-1.5 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"
                                      title="Cancelar turno"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4">
                  <h3 className="font-semibold text-stone-900">Editar Servicios, Precios y Tiempos</h3>
                  {editandoServicio && (
                    <form onSubmit={guardarEdicionServicio} className="p-4 bg-rose-50 rounded-xl border border-rose-200 space-y-3">
                      <p className="text-xs font-bold text-rose-900 uppercase">Editando servicio</p>
                      <input
                        type="text"
                        value={editandoServicio.nombre}
                        onChange={(e) => setEditandoServicio({ ...editandoServicio, nombre: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border text-sm bg-white"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[11px] text-stone-600">Efectivo ($)</label>
                          <input
                            type="number"
                            value={editandoServicio.precio_efectivo}
                            onChange={(e) => setEditandoServicio({ ...editandoServicio, precio_efectivo: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border text-sm bg-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-stone-600">Lista ($)</label>
                          <input
                            type="number"
                            value={editandoServicio.precio_lista || ''}
                            onChange={(e) => setEditandoServicio({ ...editandoServicio, precio_lista: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border text-sm bg-white"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-stone-600">Minutos</label>
                          <input
                            type="number"
                            step="5"
                            value={editandoServicio.duracion_min}
                            onChange={(e) => setEditandoServicio({ ...editandoServicio, duracion_min: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border text-sm bg-white"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button type="submit" className="bg-rose-600 text-white px-4 py-2 rounded-lg text-xs font-semibold">
                          Guardar cambios
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditandoServicio(null)}
                          className="bg-white text-stone-600 px-4 py-2 rounded-lg text-xs border"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-stone-100 max-h-[500px] overflow-y-auto">
                    {servicios.map((s) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-rose-600 mr-2">{s.categoria}</span>
                          <span className="font-medium text-stone-800">{s.nombre}</span>
                          <p className="text-xs text-stone-500">
                            Ef: ${s.precio_efectivo.toLocaleString('es-AR')}
                            {s.precio_lista ? ` | Lista: $${s.precio_lista.toLocaleString('es-AR')}` : ''} • {s.duracion_min} min
                          </p>
                        </div>
                        <button
                          onClick={() => setEditandoServicio(s)}
                          className="p-2 text-stone-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : reservaConfirmada ? (
          <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-sm space-y-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-serif font-semibold text-stone-900">¡Turno Pre-Reservado!</h2>
              <p className="text-sm text-stone-600">
                Para confirmar definitivamente tu lugar, aboná la <strong>seña del 50%</strong> y envianos el comprobante por WhatsApp.
              </p>
            </div>

            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-rose-800">
                  Monto de seña (50%)
                </span>
                <span className="text-xl font-bold text-rose-700">
                  ${reservaConfirmada.monto_sena.toLocaleString('es-AR')}
                </span>
              </div>

              <div className="bg-white rounded-xl p-3 border border-rose-100 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-stone-500">Alias Mercado Pago</p>
                  <p className="font-mono font-bold text-base text-stone-900">{ALIAS_MP}</p>
                </div>
                <button
                  onClick={copiarAlias}
                  className="px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium flex items-center gap-1.5 hover:bg-stone-800"
                >
                  {aliasCopiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {aliasCopiado ? 'Copiado' : 'Copiar Alias'}
                </button>
              </div>
            </div>

            <div className="bg-stone-50 rounded-2xl p-4 text-sm space-y-2 border border-stone-200">
              <div className="flex justify-between">
                <span className="text-stone-500">Fecha y hora:</span>
                <span className="font-semibold">
                  {reservaConfirmada.fecha.split('-').reverse().join('/')} a las {reservaConfirmada.hora_inicio} hs
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Profesional:</span>
                <span className="font-semibold">{reservaConfirmada.profesional_nombre}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Total ({reservaConfirmada.metodo_pago}):</span>
                <span className="font-semibold">${reservaConfirmada.total.toLocaleString('es-AR')}</span>
              </div>
            </div>

            <a
              href={armarLinkWhatsapp(reservaConfirmada)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition"
            >
              <MessageCircle className="w-5 h-5" />
              Enviar comprobante por WhatsApp
            </a>

            <button
              onClick={() => {
                setReservaConfirmada(null);
                setCarrito([]);
                setHoraSeleccionada('');
                setPaso(1);
              }}
              className="w-full text-xs text-stone-500 hover:text-stone-800 py-2"
            >
              Hacer otra reserva
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-stone-200 text-xs font-medium">
              <span className={paso >= 1 ? 'text-rose-600 font-bold' : 'text-stone-400'}>1. Servicios</span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
              <span className={paso >= 2 ? 'text-rose-600 font-bold' : 'text-stone-400'}>2. Día y Hora</span>
              <ChevronRight className="w-4 h-4 text-stone-300" />
              <span className={paso >= 3 ? 'text-rose-600 font-bold' : 'text-stone-400'}>3. Tus Datos</span>
            </div>

            {paso === 1 && (
              <div className="space-y-5">
                <div className="bg-white p-4 rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-stone-800">Modalidad de pago en el local</p>
                    <p className="text-[11px] text-stone-500">Las promociones aplican únicamente en efectivo</p>
                  </div>
                  <div className="flex bg-stone-100 p-1 rounded-xl">
                    <button
                      onClick={() => setMetodoPago('Efectivo')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        metodoPago === 'Efectivo' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
                      }`}
                    >
                      Efectivo
                    </button>
                    <button
                      disabled={requiereSoloEfectivo}
                      onClick={() => setMetodoPago('Lista')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                        metodoPago === 'Lista'
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-500 disabled:opacity-40'
                      }`}
                    >
                      Precio Lista
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {categorias.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCategoriaActiva(cat)}
                      className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition ${
                        categoriaActiva === cat
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {cargando ? (
                  <p className="text-center text-sm text-stone-400 py-10">Cargando catálogo de Alma...</p>
                ) : (
                  <div className="space-y-6">
                    {subcategorias.map((sub) => (
                      <div key={sub} className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">{sub}</h3>
                        <div className="space-y-2">
                          {serviciosFiltrados
                            .filter((s) => (s.subcategoria || 'General') === sub)
                            .map((s) => {
                              const seleccionado = carrito.some((item) => item.id === s.id);
                              const precioMostrar =
                                metodoPago === 'Efectivo' || !s.precio_lista ? s.precio_efectivo : s.precio_lista;

                              return (
                                <div
                                  key={s.id}
                                  onClick={() => toggleServicio(s)}
                                  className={`p-4 rounded-2xl border cursor-pointer transition flex items-start justify-between gap-3 ${
                                    seleccionado
                                      ? 'bg-rose-50/70 border-rose-500 ring-1 ring-rose-500'
                                      : 'bg-white border-stone-200 hover:border-rose-300'
                                  }`}
                                >
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <h4 className="font-semibold text-sm text-stone-900">{s.nombre}</h4>
                                      {s.solo_efectivo && (
                                        <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                          Solo Efectivo
                                        </span>
                                      )}
                                    </div>
                                    {s.descripcion && (
                                      <p className="text-xs text-stone-500 leading-relaxed">{s.descripcion}</p>
                                    )}
                                    <p className="text-[11px] text-stone-400 flex items-center gap-1 pt-0.5">
                                      <Clock className="w-3 h-3" /> {s.duracion_min} min aprox.
                                    </p>
                                  </div>

                                  <div className="text-right shrink-0 space-y-1.5">
                                    <p className="font-bold text-sm text-stone-900">
                                      ${precioMostrar.toLocaleString('es-AR')}
                                    </p>
                                    <span
                                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                        seleccionado
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-stone-100 text-stone-500'
                                      }`}
                                    >
                                      {seleccionado ? '✓' : '+'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {paso === 2 && (
              <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-5">
                <button
                  onClick={() => setPaso(1)}
                  className="text-xs text-stone-500 hover:text-stone-900 flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Volver a servicios
                </button>

                <div>
                  <label className="block text-xs font-bold uppercase text-stone-600 mb-2">
                    1. Elegí la fecha (Lun a Vie 9:30–18:30 | Sáb 9:30–15:00)
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={fechaSeleccionada}
                    onChange={(e) => {
                      setFechaSeleccionada(e.target.value);
                      setHoraSeleccionada('');
                    }}
                    className="w-full px-4 py-3 rounded-xl border border-stone-300 text-sm font-medium focus:outline-none focus:border-rose-500"
                  />
                </div>

                {!sinEleccionProfesional && (
                  <div>
                    <label className="block text-xs font-bold uppercase text-stone-600 mb-2">
                      2. Profesional (opcional)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        onClick={() => { setProfesionalSeleccionada('cualquiera'); setHoraSeleccionada(''); }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-semibold border ${
                          profesionalSeleccionada === 'cualquiera'
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-stone-50 text-stone-700 border-stone-200'
                        }`}
                      >
                        Indistinto
                      </button>
                      {profesionalesCompatibles.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => { setProfesionalSeleccionada(String(p.id)); setHoraSeleccionada(''); }}
                          className={`py-2.5 px-3 rounded-xl text-xs font-semibold border ${
                            String(profesionalSeleccionada) === String(p.id)
                              ? 'bg-stone-900 text-white border-stone-900'
                              : 'bg-stone-50 text-stone-700 border-stone-200'
                          }`}
                        >
                          {p.nombre}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold uppercase text-stone-600 mb-2">
                    3. Horarios disponibles ({duracionTotal} min totales)
                  </label>

                  {errorDiaPromo ? (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorDiaPromo}</span>
                    </div>
                  ) : horariosDisponibles.length === 0 ? (
                    <p className="text-xs text-stone-500 bg-stone-50 p-4 rounded-xl text-center">
                      No hay horarios disponibles para esta fecha o combinación. Probá con otro día.
                    </p>
                  ) : (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {horariosDisponibles.map((hora) => (
                        <button
                          key={hora}
                          onClick={() => setHoraSeleccionada(hora)}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                            horaSeleccionada === hora
                              ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                              : 'bg-white text-stone-700 border-stone-200 hover:border-rose-400'
                          }`}
                        >
                          {hora}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {paso === 3 && (
              <form onSubmit={confirmarReserva} className="bg-white p-5 rounded-2xl border border-stone-200 space-y-5">
                <button
                  type="button"
                  onClick={() => setPaso(2)}
                  className="text-xs text-stone-500 hover:text-stone-900 flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Cambiar horario
                </button>

                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-2 text-xs">
                  <p className="font-bold text-stone-800 uppercase">Resumen de tu turno</p>
                  <p>
                    <strong>Fecha:</strong> {fechaSeleccionada.split('-').reverse().join('/')} a las{' '}
                    <strong>{horaSeleccionada} hs</strong>
                  </p>
                  <div className="space-y-1 pt-1 border-t border-stone-200">
                    {carrito.map((s) => (
                      <div key={s.id} className="flex justify-between">
                        <span>{s.nombre}</span>
                        <span>
                          ${(metodoPago === 'Efectivo' || !s.precio_lista ? s.precio_efectivo : s.precio_lista).toLocaleString('es-AR')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between font-bold text-sm pt-2 border-t border-stone-200 text-stone-900">
                    <span>Total ({metodoPago})</span>
                    <span>${totalPagar.toLocaleString('es-AR')}</span>
                  </div>
                  <div className="flex justify-between font-bold text-rose-700">
                    <span>Seña requerida (50%)</span>
                    <span>${montoSena.toLocaleString('es-AR')}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Nombre y Apellido *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ej: María Gómez"
                      value={clienteNombre}
                      onChange={(e) => setClienteNombre(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">Tu WhatsApp *</label>
                    <input
                      type="tel"
                      required
                      placeholder="Ej: 11 2345 6789"
                      value={clienteTelefono}
                      onChange={(e) => setClienteTelefono(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-rose-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={guardando}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-semibold py-3.5 rounded-2xl text-sm shadow-sm transition disabled:opacity-50"
                >
                  {guardando ? 'Reservando turno...' : 'Confirmar y ver datos de seña'}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {vista === 'cliente' && !reservaConfirmada && carrito.length > 0 && paso < 3 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-stone-200 p-4 shadow-lg z-40">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-stone-500">
                {carrito.length} {carrito.length === 1 ? 'servicio' : 'servicios'} ({duracionTotal} min)
              </p>
              <p className="text-base font-bold text-stone-900">
                Total: ${totalPagar.toLocaleString('es-AR')}{' '}
                <span className="text-xs font-normal text-rose-600">(Seña: ${montoSena.toLocaleString('es-AR')})</span>
              </p>
            </div>

            {paso === 1 ? (
              <button
                onClick={() => setPaso(2)}
                className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-3 rounded-xl text-sm font-semibold flex items-center gap-1.5"
              >
                Elegir horario <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                disabled={!horaSeleccionada}
                onClick={() => setPaso(3)}
                className="bg-rose-600 hover:bg-rose-700 text-white px-5 py-3 rounded-xl text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                Continuar <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
