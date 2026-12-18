import { FileText, Printer, Tag } from 'lucide-react';
import { Button } from '../ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/DropdownMenu';
import { downloadFile } from '../pricing/QuotationMenu';
import { pdfBlob } from '../../lib/quotation';
import { billOfLadingFileName, billOfLadingPdf, labelsFileName, labelsPdf, shippingDocument } from '../../lib/labels';
import type { PricingContext } from '../../lib/pricingEngine';
import { orderLifecycle } from '../../domain/validation';
import type { Job } from '../../types';

/** Print: shipping labels (one 4×6 per piece) and the bill of lading, as PDFs built in the browser. Hidden for
 *  cancelled orders and orders with no saved items. */
export const printable = (job: Job) => orderLifecycle(job) !== 'CANCELLED' && !!job.pricingInput?.packages.length;

export function PrintMenu({ job, ctx, className = 'sm:mr-auto', saveFile = downloadFile }: { job: Job; ctx: PricingContext; className?: string; saveFile?: (name: string, file: Blob) => void }) {
  const doc = printable(job) ? shippingDocument(job, ctx) : null;
  if (!doc) return null;
  const pieces = doc.items.reduce((sum, item) => sum + item.quantity, 0);
  return <DropdownMenu modal={false}>
    <DropdownMenuTrigger asChild><Button variant="outline" className={className}><Printer /> Print</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" side="top" aria-label="Print documents">
      <DropdownMenuItem icon={Tag} onSelect={() => saveFile(labelsFileName(doc), pdfBlob(labelsPdf(doc)))}>Shipping labels (4×6) · {pieces} {pieces === 1 ? 'label' : 'labels'}</DropdownMenuItem>
      <DropdownMenuItem icon={FileText} onSelect={() => saveFile(billOfLadingFileName(doc), pdfBlob(billOfLadingPdf(doc)))}>Bill of lading</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}
