// Test bench, not yours to edit: program and data memory that answer every request exactly LAT
// clocks after it appears, with a one-clock ready, on the falling edge. The same rules as the
// repo's programs/tb.sv, so clock counts here match the ones measured on solutions/rtl.
// The test fills pmem and dmem directly, and reads dmem back.
module fixed_memory #(parameter int LAT = 10) (
  input  logic              clk,
  input  logic              reset,
  input  logic              prog_read_valid,
  input  logic [7:0]        prog_read_address,
  output logic              prog_read_ready,
  output logic [15:0]       prog_read_data,
  input  logic [3:0]        data_read_valid,
  input  logic [3:0][7:0]   data_read_address,
  output logic [3:0]        data_read_ready,
  output logic [3:0][7:0]   data_read_data,
  input  logic [3:0]        data_write_valid,
  input  logic [3:0][7:0]   data_write_address,
  input  logic [3:0][7:0]   data_write_data,
  output logic [3:0]        data_write_ready
);
  logic [15:0] pmem [256];
  logic [7:0]  dmem [256];
  int pcnt;
  int dcnt [4];
  always @(negedge clk) begin
    if (reset) begin
      prog_read_ready = 0; prog_read_data = 0; pcnt = LAT;
      for (int c = 0; c < 4; c++) begin
        data_read_ready[c] = 0; data_write_ready[c] = 0; data_read_data[c] = 0; dcnt[c] = LAT;
      end
    end else begin
      if (prog_read_ready) begin prog_read_ready = 0; pcnt = LAT; end
      else if (prog_read_valid) begin
        if (pcnt == 0) begin prog_read_ready = 1; prog_read_data = pmem[prog_read_address]; end else pcnt--;
      end
      for (int c = 0; c < 4; c++)
        if (data_read_ready[c] || data_write_ready[c]) begin
          data_read_ready[c] = 0; data_write_ready[c] = 0; dcnt[c] = LAT;
        end else if (data_read_valid[c] || data_write_valid[c]) begin
          if (dcnt[c] == 0) begin
            if (data_read_valid[c]) begin data_read_ready[c] = 1; data_read_data[c] = dmem[data_read_address[c]]; end
            else begin data_write_ready[c] = 1; dmem[data_write_address[c]] = data_write_data[c]; end
          end else dcnt[c]--;
        end
    end
  end
endmodule
