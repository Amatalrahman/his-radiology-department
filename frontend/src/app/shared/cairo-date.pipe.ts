import { Pipe, PipeTransform } from '@angular/core';
import { CairoFormat, formatCairo } from '../core/time';

/** {{ iso | cairoDate:'datetime' }} -> shown in Africa/Cairo (Angular's DatePipe cannot take IANA zones). */
@Pipe({ name: 'cairoDate' })
export class CairoDatePipe implements PipeTransform {
  transform(value: string | Date | null | undefined, format: CairoFormat = 'datetime'): string {
    return formatCairo(value, format);
  }
}
