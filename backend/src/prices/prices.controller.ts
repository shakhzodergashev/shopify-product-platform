import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { PricesService } from './prices.service.js';

@Controller('products/:id/price-history')
export class PricesController {
  constructor(private readonly pricesService: PricesService) {}

  @Get()
  findForProduct(@Param('id', ParseIntPipe) id: number) {
    return this.pricesService.historyForProduct(id);
  }
}
