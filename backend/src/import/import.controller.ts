import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ImportService } from './import.service.js';

@Controller('stores/:id')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  // 202 Accepted = "started, not finished yet". The import runs in the background.
  @Post('import')
  @HttpCode(202)
  start(@Param('id', ParseIntPipe) id: number) {
    return this.importService.startImport(id);
  }

  // Import history and progress of one store.
  @Get('imports')
  findRuns(@Param('id', ParseIntPipe) id: number) {
    return this.importService.findRuns(id);
  }
}
