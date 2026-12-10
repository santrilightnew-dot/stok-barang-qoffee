/**
 * Ekspor laporan ke Excel (.xlsx) dan PDF. Library dimuat saat dibutuhkan
 * (dynamic import) agar aplikasi tetap ringan saat dibuka.
 */
export interface Tabel {
  judul: string;
  kolom: string[];
  baris: (string | number)[][];
}

export interface DokumenLaporan {
  judul: string;
  subjudul: string[];
  tabel: Tabel[];
  namaFile: string;
}

function unduh(blob: Blob, nama: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function eksporExcel(d: DokumenLaporan) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const t of d.tabel) {
    const aoa = [[d.judul], ...d.subjudul.map((s) => [s]), [], [t.judul], t.kolom, ...t.baris];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = t.kolom.map((k, i) => ({
      wch: Math.min(40, Math.max(k.length, ...t.baris.map((r) => String(r[i] ?? '').length)) + 2),
    }));
    // Nama sheet Excel maks 31 karakter & tanpa karakter khusus
    XLSX.utils.book_append_sheet(wb, ws, t.judul.replace(/[\\/?*[\]:]/g, '').slice(0, 31));
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  unduh(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${d.namaFile}.xlsx`);
}

export async function eksporPdf(d: DokumenLaporan) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const lebar = doc.internal.pageSize.getWidth();
  doc.setFillColor(11, 79, 214);
  doc.rect(0, 0, lebar, 70, 'F');
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(d.judul, 40, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(d.subjudul.join('  |  '), 40, 52, { maxWidth: lebar - 80 });
  let y = 92;
  for (const t of d.tabel) {
    doc.setTextColor(20, 33, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    if (y > doc.internal.pageSize.getHeight() - 80) {
      doc.addPage();
      y = 50;
    }
    doc.text(t.judul, 40, y);
    autoTable(doc, {
      startY: y + 8,
      head: [t.kolom],
      body: t.baris.length ? t.baris.map((r) => r.map(String)) : [[{ content: 'Tidak ada data', colSpan: t.kolom.length }]] as never,
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [21, 101, 240], textColor: 255 },
      alternateRowStyles: { fillColor: [244, 247, 253] },
      margin: { left: 40, right: 40 },
    });
    y = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY ?? y) + 28;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(134, 147, 173);
    doc.text(`Manajemen Stok Barang · Halaman ${i}/${n}`, lebar / 2, doc.internal.pageSize.getHeight() - 20, { align: 'center' });
  }
  doc.save(`${d.namaFile}.pdf`);
}
