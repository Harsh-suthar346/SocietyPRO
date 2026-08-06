import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { Calendar, Clock, Plus, X } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

export default function AmenitiesPage() {
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const [showBook, setShowBook] = useState(false);
  const [form, setForm] = useState({ amenity_id: '', booking_date: '', start_time: '', end_time: '' });

  const { data: amenities, isLoading: loadingAmenities } = useQuery('amenities', () => api.get('/amenities').then(r => r.data));
  const { data: bookings, isLoading: loadingBookings } = useQuery('bookings', () => api.get('/amenities/bookings').then(r => r.data));

  const bookMutation = useMutation(
    newBooking => api.post('/amenities/book', newBooking),
    {
      onSuccess: () => {
        toast.success('Amenity booked successfully');
        qc.invalidateQueries('bookings');
        setShowBook(false);
        setForm({ amenity_id: '', booking_date: '', start_time: '', end_time: '' });
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to book amenity')
    }
  );

  const cancelMutation = useMutation(
    bookingId => api.put(`/amenities/bookings/${bookingId}/cancel`),
    {
      onSuccess: () => {
        toast.success('Booking cancelled');
        qc.invalidateQueries('bookings');
      },
      onError: err => toast.error('Failed to cancel booking')
    }
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    bookMutation.mutate(form);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Amenities & Facilities</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Book clubhouse, pool, and courts</p>
        </div>
        {!isAdmin && (
          <button className="btn btn-primary text-sm" onClick={() => setShowBook(true)}>
            <Plus size={16} /> Book Amenity
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {loadingAmenities ? (
          <div className="col-span-3 p-8 text-center text-gray-400">Loading amenities...</div>
        ) : (
          amenities?.map(a => (
            <div key={a.id} className="card p-5 border-t-4 border-t-brand-500">
              <h3 className="font-bold text-lg text-gray-900 dark:text-gray-100">{a.name}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 h-10">{a.description}</p>
              <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 flex justify-between items-center">
                <span className="text-xs text-gray-500">Booking Fee</span>
                <span className="font-semibold text-brand-700 dark:text-brand-400">
                  {parseFloat(a.booking_fee) > 0 ? `₹${parseFloat(a.booking_fee)}/slot` : 'Free'}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card overflow-hidden mt-6">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">Upcoming Bookings</h2>
        </div>
        
        {loadingBookings ? (
          <div className="p-8 text-center text-gray-400">Loading bookings...</div>
        ) : !bookings?.length ? (
          <div className="p-8 text-center text-gray-400">No upcoming bookings.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  <th className="th">Amenity</th>
                  {isAdmin && <th className="th">Flat / Resident</th>}
                  <th className="th">Date</th>
                  <th className="th">Time Slot</th>
                  <th className="th">Status</th>
                  <th className="th">Action</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map(b => (
                  <tr key={b.id} className="table-row">
                    <td className="td font-medium text-gray-900 dark:text-gray-100">{b.amenity_name}</td>
                    {isAdmin && (
                      <td className="td">
                        <div className="font-bold text-gray-700 dark:text-gray-300">{b.flat_number}</div>
                        <div className="text-xs text-gray-500">{b.booked_by_name}</div>
                      </td>
                    )}
                    <td className="td text-sm text-gray-600 dark:text-gray-400">
                      {new Date(b.booking_date).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' })}
                    </td>
                    <td className="td text-sm text-gray-600 dark:text-gray-400 flex items-center gap-1.5">
                      <Clock size={14} className="text-gray-400" />
                      {b.start_time.substring(0, 5)} - {b.end_time.substring(0, 5)}
                    </td>
                    <td className="td">
                      {b.status === 'confirmed' 
                        ? <span className="badge badge-green">CONFIRMED</span>
                        : <span className="badge badge-gray">CANCELLED</span>}
                    </td>
                    <td className="td">
                      {b.status === 'confirmed' && (isAdmin || b.booked_by === user.id) && (
                        <button onClick={() => cancelMutation.mutate(b.id)} className="btn btn-ghost text-red-600 py-1 px-2 text-xs hover:bg-red-50">
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Book Modal */}
      {showBook && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-4 flex items-center gap-2">
              <Calendar size={18} className="text-brand-600" /> Book Amenity
            </h2>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Select Facility</label>
                <select className="input" required value={form.amenity_id} onChange={e => setForm({...form, amenity_id: e.target.value})}>
                  <option value="">Choose...</option>
                  {amenities?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>

              <div>
                <label className="label">Date</label>
                <input type="date" className="input" required min={new Date().toISOString().split('T')[0]} value={form.booking_date} onChange={e => setForm({...form, booking_date: e.target.value})} />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Start Time</label>
                  <input type="time" className="input" required value={form.start_time} onChange={e => setForm({...form, start_time: e.target.value})} />
                </div>
                <div>
                  <label className="label">End Time</label>
                  <input type="time" className="input" required value={form.end_time} onChange={e => setForm({...form, end_time: e.target.value})} />
                </div>
              </div>

              <div className="flex gap-3 justify-end mt-6 pt-2 border-t border-gray-100 dark:border-gray-800">
                <button type="button" className="btn btn-ghost" onClick={() => setShowBook(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={bookMutation.isLoading}>
                  {bookMutation.isLoading ? 'Booking...' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
